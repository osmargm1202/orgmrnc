use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use anyhow::{anyhow, bail, Context, Result};
use chardetng::EncodingDetector;
use chrono::{DateTime, NaiveDate, NaiveDateTime, Utc};
use clap::{Parser, Subcommand};
use csv::StringRecord;
use duckdb::Connection;
use reqwest::header::LAST_MODIFIED;
use sha2::{Digest, Sha256};
use zip::ZipArchive;

#[derive(Parser, Debug)]
#[command(name = "pipeline-rust", version, about = "RNC ingestion pipeline")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    Ingest(IngestArgs),
    ResolveSource(ResolveSourceArgs),
}

#[derive(clap::Args, Debug)]
struct CommonArgs {
    #[arg(long, default_value = ".pipeline-rust")]
    workdir: PathBuf,

    #[arg(long, default_value = "apps/tui/data/rnc.duckdb")]
    database: PathBuf,

    #[arg(long)]
    source_updated_at: Option<String>,
}

#[derive(clap::Args, Debug)]
struct IngestArgs {
    #[arg(long)]
    source: String,

    /// Ruta del archivo rnc.duckdb de salida (obligatorio).
    #[arg(long, required = true)]
    output: PathBuf,

    #[command(flatten)]
    common: CommonArgs,
}

#[derive(clap::Args, Debug)]
struct ResolveSourceArgs {
    #[arg(long)]
    source: String,

    #[command(flatten)]
    common: CommonArgs,
}

#[derive(Debug, Clone)]
struct SourceInfo {
    source_ref: String,
    local_path: PathBuf,
    source_updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug)]
struct NormalizationResult {
    path: PathBuf,
    encoding: String,
}

#[derive(Debug, Clone)]
struct RncRecord {
    rnc: String,
    legal_name: String,
    commercial_name: Option<String>,
    status: Option<String>,
    economic_activity: Option<String>,
    regimen: Option<String>,
}

#[derive(Debug)]
struct ValidationResult {
    records: Vec<RncRecord>,
}

fn main() -> Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Commands::Ingest(args) => run_ingestion(args),
        Commands::ResolveSource(args) => {
            let source = resolve_source(
                &args.source,
                &args.common.workdir,
                parse_source_updated_at(args.common.source_updated_at.as_deref())?,
            )?;
            println!("source_ref={}", source.source_ref);
            println!("local_path={}", source.local_path.display());
            println!(
                "source_updated_at={}",
                source
                    .source_updated_at
                    .map(|dt| dt.to_rfc3339())
                    .unwrap_or_else(|| "none".to_string())
            );
            Ok(())
        }
    }
}

fn run_ingestion(args: IngestArgs) -> Result<()> {
    let source_updated_at = parse_source_updated_at(args.common.source_updated_at.as_deref())?;
    let source = resolve_source(&args.source, &args.common.workdir, source_updated_at)?;
    let extracted = extract_archive(&source.local_path, &args.common.workdir)?;
    let normalized = normalize_encoding(&extracted, &args.common.workdir)?;
    let validated = validate_data(&normalized.path)?;
    load_to_duckdb(&args.output, &source, &validated.records)?;

    println!("ingestion_status=ok");
    println!("records_loaded={}", validated.records.len());
    println!("normalized_encoding={}", normalized.encoding);
    println!(
        "source_updated_at={}",
        source
            .source_updated_at
            .map(|dt| dt.to_rfc3339())
            .unwrap_or_else(|| "none".to_string())
    );
    println!("database={}", args.output.display());
    Ok(())
}

fn parse_source_updated_at(value: Option<&str>) -> Result<Option<DateTime<Utc>>> {
    match value {
        Some(v) => {
            let value = v.trim();

            if let Ok(parsed) = DateTime::parse_from_rfc3339(value) {
                return Ok(Some(parsed.with_timezone(&Utc)));
            }

            if let Ok(parsed) = DateTime::parse_from_rfc2822(value) {
                return Ok(Some(parsed.with_timezone(&Utc)));
            }

            const OFFSET_DATETIME_FORMATS: &[&str] = &[
                "%Y-%m-%d %H:%M:%S%:z",
                "%Y-%m-%d %H:%M%:z",
                "%Y-%m-%dT%H:%M:%S%:z",
                "%Y-%m-%dT%H:%M%:z",
                "%Y/%m/%d %H:%M:%S%:z",
                "%Y/%m/%d %H:%M%:z",
            ];
            for format in OFFSET_DATETIME_FORMATS {
                if let Ok(parsed) = DateTime::parse_from_str(value, format) {
                    return Ok(Some(parsed.with_timezone(&Utc)));
                }
            }

            const NAIVE_DATETIME_FORMATS: &[&str] = &[
                "%Y-%m-%d %H:%M:%S",
                "%Y-%m-%d %H:%M",
                "%Y-%m-%dT%H:%M:%S",
                "%Y-%m-%dT%H:%M",
                "%Y/%m/%d %H:%M:%S",
                "%Y/%m/%d %H:%M",
            ];
            for format in NAIVE_DATETIME_FORMATS {
                if let Ok(parsed) = NaiveDateTime::parse_from_str(value, format) {
                    return Ok(Some(parsed.and_utc()));
                }
            }

            const DATE_ONLY_FORMATS: &[&str] = &["%Y-%m-%d", "%Y/%m/%d"];
            for format in DATE_ONLY_FORMATS {
                if let Ok(parsed) = NaiveDate::parse_from_str(value, format) {
                    return Ok(Some(
                        parsed
                            .and_hms_opt(0, 0, 0)
                            .expect("valid midnight")
                            .and_utc(),
                    ));
                }
            }

            bail!("invalid --source-updated-at value: {v}")
        }
        None => Ok(None),
    }
}

fn resolve_source(
    source: &str,
    workdir: &Path,
    override_updated: Option<DateTime<Utc>>,
) -> Result<SourceInfo> {
    let download_dir = workdir.join("download");
    fs::create_dir_all(&download_dir).context("failed to create download directory")?;

    if source.starts_with("http://") || source.starts_with("https://") {
        let response = reqwest::blocking::get(source)
            .with_context(|| format!("failed to download source: {source}"))?;
        if !response.status().is_success() {
            bail!(
                "download failed with status {} for {source}",
                response.status()
            );
        }

        let inferred_name = source
            .rsplit('/')
            .next()
            .filter(|value| !value.is_empty())
            .unwrap_or("source.zip");
        let target_path = download_dir.join(inferred_name);

        let mut output =
            File::create(&target_path).context("failed to create downloaded source file")?;
        let last_modified = response
            .headers()
            .get(LAST_MODIFIED)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| DateTime::parse_from_rfc2822(value).ok())
            .map(|value| value.with_timezone(&Utc));
        let body = response.bytes().context("failed to read downloaded body")?;
        output
            .write_all(&body)
            .context("failed to persist downloaded source")?;

        return Ok(SourceInfo {
            source_ref: source.to_string(),
            local_path: target_path,
            source_updated_at: override_updated.or(last_modified),
        });
    }

    let local_path = PathBuf::from(source);
    if !local_path.exists() {
        bail!("source file not found: {}", local_path.display());
    }

    let local_meta = fs::metadata(&local_path).context("failed to read source metadata")?;
    let file_mtime = local_meta.modified().ok().map(DateTime::<Utc>::from);

    Ok(SourceInfo {
        source_ref: local_path.to_string_lossy().to_string(),
        local_path,
        source_updated_at: override_updated.or(file_mtime),
    })
}

fn extract_archive(source_path: &Path, workdir: &Path) -> Result<PathBuf> {
    let extract_dir = workdir.join("extracted");
    if extract_dir.exists() {
        fs::remove_dir_all(&extract_dir).context("failed to clean extraction directory")?;
    }
    fs::create_dir_all(&extract_dir).context("failed to create extraction directory")?;

    let extension = source_path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
        .unwrap_or_default();

    if extension == "zip" {
        let file = File::open(source_path)
            .with_context(|| format!("failed to open archive: {}", source_path.display()))?;
        let mut archive = ZipArchive::new(file).context("failed to read zip archive")?;

        for index in 0..archive.len() {
            let mut entry = archive
                .by_index(index)
                .context("failed to read zip entry")?;
            if !entry.is_file() {
                continue;
            }

            let entry_name = entry.name().to_ascii_lowercase();
            if !entry_name.ends_with(".csv") {
                continue;
            }

            let extracted_path = extract_dir.join("source.csv");
            let mut out =
                File::create(&extracted_path).context("failed to create extracted csv")?;
            std::io::copy(&mut entry, &mut out).context("failed to extract csv from archive")?;
            return Ok(extracted_path);
        }

        bail!("zip archive does not contain a csv file")
    }

    if extension == "csv" {
        let extracted_path = extract_dir.join("source.csv");
        fs::copy(source_path, &extracted_path).context("failed to stage csv source")?;
        return Ok(extracted_path);
    }

    bail!(
        "unsupported source extension for {} (expected .zip or .csv)",
        source_path.display()
    )
}

fn normalize_encoding(csv_path: &Path, workdir: &Path) -> Result<NormalizationResult> {
    let mut bytes = Vec::new();
    File::open(csv_path)
        .with_context(|| format!("failed to open extracted csv: {}", csv_path.display()))?
        .read_to_end(&mut bytes)
        .context("failed to read extracted csv")?;

    let mut detector = EncodingDetector::new();
    detector.feed(&bytes, true);
    let guessed = detector.guess(None, true);

    let mut selected = guessed;
    if std::str::from_utf8(&bytes).is_ok() {
        selected = encoding_rs::UTF_8;
    }

    let (decoded, _, _) = selected.decode(&bytes);
    let normalized_dir = workdir.join("normalized");
    fs::create_dir_all(&normalized_dir).context("failed to create normalized directory")?;
    let normalized_path = normalized_dir.join("source.utf8.csv");

    let mut out = File::create(&normalized_path).context("failed to create normalized csv")?;
    out.write_all(decoded.as_bytes())
        .context("failed to write normalized csv")?;

    Ok(NormalizationResult {
        path: normalized_path,
        encoding: selected.name().to_string(),
    })
}

fn validate_data(normalized_csv_path: &Path) -> Result<ValidationResult> {
    let mut reader = csv::ReaderBuilder::new()
        .flexible(true)
        .from_path(normalized_csv_path)
        .with_context(|| {
            format!(
                "failed to open normalized csv: {}",
                normalized_csv_path.display()
            )
        })?;

    let headers = reader
        .headers()
        .context("failed to read csv headers")?
        .clone();

    let rnc_idx = find_header_index(&headers, &["rnc", "numero_rnc", "numero de rnc"])
        .ok_or_else(|| anyhow!("missing required RNC column"))?;
    let legal_name_idx = find_header_index(
        &headers,
        &[
            "razon social",
            "razon_social",
            "nombre o razon social",
            "nombre",
            "denominacion",
        ],
    )
    .ok_or_else(|| anyhow!("missing required legal name column"))?;

    let commercial_name_idx = find_header_index(
        &headers,
        &["nombre comercial", "nombre_comercial", "comercial"],
    );
    let status_idx = find_header_index(&headers, &["estado", "estatus", "status"]);
    let activity_idx = find_header_index(
        &headers,
        &["actividad economica", "actividad_economica", "actividad"],
    );
    let regimen_idx = find_header_index(
        &headers,
        &[
            "regimen de pago",
            "regimen_pago",
            "regimen_de_pago",
            "regimen",
            "regimen de tributacion",
        ],
    );

    let mut records = Vec::new();
    for (line, row) in reader.records().enumerate() {
        let record = row.with_context(|| format!("failed to parse csv row {}", line + 2))?;
        let rnc = value_at(&record, rnc_idx).trim().to_string();
        let legal_name = value_at(&record, legal_name_idx).trim().to_string();

        if rnc.is_empty() {
            bail!("invalid row {}: RNC is empty", line + 2);
        }
        if legal_name.is_empty() {
            bail!("invalid row {}: legal name is empty", line + 2);
        }

        records.push(RncRecord {
            rnc,
            legal_name,
            commercial_name: idx_to_opt(&record, commercial_name_idx),
            status: idx_to_opt(&record, status_idx),
            economic_activity: idx_to_opt(&record, activity_idx),
            regimen: idx_to_opt(&record, regimen_idx),
        });
    }

    if records.is_empty() {
        bail!("csv has no data rows")
    }

    Ok(ValidationResult { records })
}

fn find_header_index(headers: &StringRecord, aliases: &[&str]) -> Option<usize> {
    headers.iter().enumerate().find_map(|(index, header)| {
        let normalized = normalize_header(header);
        if aliases
            .iter()
            .any(|candidate| normalized == normalize_header(candidate))
        {
            Some(index)
        } else {
            None
        }
    })
}

fn normalize_header(value: &str) -> String {
    let normalized = normalize_mojibake(value.trim().to_lowercase().replace('_', " ").as_str());

    let ascii_only = normalized
        .chars()
        .map(strip_diacritic)
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch.is_ascii_whitespace() {
                ch
            } else {
                ' '
            }
        })
        .collect::<String>();

    ascii_only.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn normalize_mojibake(value: &str) -> String {
    const COMMON_MOJIBAKE: &[(&str, &str)] = &[
        ("ã¡", "a"),
        ("ã©", "e"),
        ("ã\u{ad}", "i"),
        ("ã³", "o"),
        ("ãº", "u"),
        ("ã±", "n"),
        ("ã“", "o"),
        ("ã‰", "e"),
        ("ãš", "u"),
        ("ã‘", "n"),
    ];

    let mut normalized = value.to_string();
    for (needle, replacement) in COMMON_MOJIBAKE {
        normalized = normalized.replace(needle, replacement);
    }
    normalized
}

fn strip_diacritic(value: char) -> char {
    match value {
        'a' | 'á' | 'à' | 'ä' | 'â' | 'ã' | 'å' => 'a',
        'e' | 'é' | 'è' | 'ë' | 'ê' => 'e',
        'i' | 'í' | 'ì' | 'ï' | 'î' => 'i',
        'o' | 'ó' | 'ò' | 'ö' | 'ô' | 'õ' => 'o',
        'u' | 'ú' | 'ù' | 'ü' | 'û' => 'u',
        'n' | 'ñ' => 'n',
        'c' | 'ç' => 'c',
        other => other,
    }
}

fn value_at(record: &StringRecord, index: usize) -> &str {
    record.get(index).unwrap_or("")
}

fn idx_to_opt(record: &StringRecord, idx: Option<usize>) -> Option<String> {
    idx.and_then(|index| {
        let value = value_at(record, index).trim();
        if value.is_empty() {
            None
        } else {
            Some(value.to_string())
        }
    })
}

fn load_to_duckdb(database_path: &Path, source: &SourceInfo, records: &[RncRecord]) -> Result<()> {
    if let Some(parent) = database_path.parent() {
        fs::create_dir_all(parent).context("failed to create database directory")?;
    }

    let mut source_bytes = Vec::new();
    File::open(&source.local_path)
        .with_context(|| {
            format!(
                "failed to open source for hashing: {}",
                source.local_path.display()
            )
        })?
        .read_to_end(&mut source_bytes)
        .context("failed to read source for hashing")?;
    let source_sha = format!("{:x}", Sha256::digest(&source_bytes));

    let mut connection = Connection::open(database_path)
        .with_context(|| format!("failed to open duckdb: {}", database_path.display()))?;
    let transaction = connection
        .transaction()
        .context("failed to start transaction")?;

    transaction.execute_batch(
        "
        DROP TABLE IF EXISTS rnc_records;
        CREATE TABLE IF NOT EXISTS rnc_records (
          rnc TEXT NOT NULL,
          legal_name TEXT NOT NULL,
          commercial_name TEXT,
          status TEXT,
          economic_activity TEXT,
          regimen TEXT
        );
        ",
    )?;

    {
        let mut statement = transaction.prepare(
            "INSERT INTO rnc_records (rnc, legal_name, commercial_name, status, economic_activity, regimen)
             VALUES (?, ?, ?, ?, ?, ?)",
        )?;
        for record in records {
            statement.execute(duckdb::params![
                record.rnc,
                record.legal_name,
                record.commercial_name,
                record.status,
                record.economic_activity,
                record.regimen
            ])?;
        }
    }

    transaction.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS rnc_ingestion_metadata (
          id INTEGER PRIMARY KEY,
          source_ref TEXT NOT NULL,
          source_sha256 TEXT NOT NULL,
          source_updated_at TIMESTAMP,
          row_count INTEGER NOT NULL,
          ingested_at TIMESTAMP NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_rnc_records_rnc ON rnc_records (rnc);
        CREATE INDEX IF NOT EXISTS idx_rnc_records_legal_name ON rnc_records (legal_name);
        ",
    )?;

    let source_updated_at = source
        .source_updated_at
        .map(|value| value.format("%Y-%m-%d %H:%M:%S").to_string());
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    transaction.execute(
        "INSERT OR REPLACE INTO rnc_ingestion_metadata
         (id, source_ref, source_sha256, source_updated_at, row_count, ingested_at)
         VALUES (1, ?, ?, ?, ?, ?)",
        duckdb::params![
            source.source_ref,
            source_sha,
            source_updated_at,
            records.len() as i64,
            now
        ],
    )?;

    transaction
        .commit()
        .context("failed to commit ingestion transaction")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_header_tokens() {
        assert_eq!(normalize_header("Razon_Social"), "razon social");
        assert_eq!(normalize_header(" Numero   de RNC "), "numero de rnc");
        assert_eq!(normalize_header("RAZÓN SOCIAL"), "razon social");
        assert_eq!(normalize_header("RAZÃ“N SOCIAL"), "razon social");
    }

    #[test]
    fn finds_headers_with_aliases() {
        let headers = StringRecord::from(vec!["RNC", "Nombre o Razon Social", "Estado"]);
        assert_eq!(
            find_header_index(&headers, &["numero_rnc", "rnc", "numero de rnc"]),
            Some(0)
        );
        assert_eq!(
            find_header_index(&headers, &["razon social", "nombre o razon social"]),
            Some(1)
        );

        let accented = StringRecord::from(vec!["RNC", "RAZÓN SOCIAL", "ESTADO"]);
        assert_eq!(
            find_header_index(&accented, &["razon social", "nombre o razon social"]),
            Some(1)
        );

        let mojibake = StringRecord::from(vec!["RNC", "RAZÃ“N SOCIAL", "ESTADO"]);
        assert_eq!(
            find_header_index(&mojibake, &["razon social", "nombre o razon social"]),
            Some(1)
        );
    }

    #[test]
    fn parses_source_updated_override() {
        let value = parse_source_updated_at(Some("2025-01-01T00:00:00Z"))
            .expect("should parse")
            .expect("value expected");
        assert_eq!(value.to_rfc3339(), "2025-01-01T00:00:00+00:00");
    }

    #[test]
    fn parses_source_updated_date_only_override() {
        let value = parse_source_updated_at(Some("2026-02-28"))
            .expect("should parse")
            .expect("value expected");
        assert_eq!(value.to_rfc3339(), "2026-02-28T00:00:00+00:00");
    }

    #[test]
    fn parses_source_updated_common_datetime_override() {
        let value = parse_source_updated_at(Some("2026-02-28 13:45:59"))
            .expect("should parse")
            .expect("value expected");
        assert_eq!(value.to_rfc3339(), "2026-02-28T13:45:59+00:00");
    }

    #[test]
    fn rejects_invalid_source_updated_override() {
        let result = parse_source_updated_at(Some("bad-value"));
        assert!(result.is_err());
    }

    #[test]
    fn resolves_local_source_when_exists() {
        let tmp = std::env::temp_dir().join("pipeline-rust-local-source-test");
        if tmp.exists() {
            fs::remove_dir_all(&tmp).expect("cleanup temp dir");
        }
        fs::create_dir_all(&tmp).expect("create temp dir");

        let file_path = tmp.join("source.csv");
        fs::write(&file_path, "RNC,Razon Social\n1,Empresa").expect("write source");
        let workdir = tmp.join("workdir");

        let resolved = resolve_source(&file_path.to_string_lossy(), &workdir, None)
            .expect("resolve local source");
        assert_eq!(resolved.local_path, file_path);

        fs::remove_dir_all(&tmp).expect("cleanup temp dir");
    }

    #[test]
    fn load_stage_is_idempotent_for_reruns() {
        let tmp = std::env::temp_dir().join("pipeline-rust-idempotent-load-test");
        if tmp.exists() {
            fs::remove_dir_all(&tmp).expect("cleanup temp dir");
        }
        fs::create_dir_all(&tmp).expect("create temp dir");

        let source_path = tmp.join("source.csv");
        fs::write(
            &source_path,
            "RNC,Razon Social\n1,Empresa Uno\n2,Empresa Dos",
        )
        .expect("write source");

        let source = SourceInfo {
            source_ref: source_path.to_string_lossy().to_string(),
            local_path: source_path,
            source_updated_at: None,
        };
        let database_path = tmp.join("rnc.duckdb");
        let records = vec![
            RncRecord {
                rnc: "1".to_string(),
                legal_name: "Empresa Uno".to_string(),
                commercial_name: None,
                status: Some("ACTIVO".to_string()),
                economic_activity: None,
            },
            RncRecord {
                rnc: "2".to_string(),
                legal_name: "Empresa Dos".to_string(),
                commercial_name: None,
                status: Some("ACTIVO".to_string()),
                economic_activity: None,
            },
        ];

        load_to_duckdb(&database_path, &source, &records).expect("first load should pass");
        load_to_duckdb(&database_path, &source, &records).expect("second load should pass");

        let connection = Connection::open(&database_path).expect("open database");
        let row_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM rnc_records", [], |row| row.get(0))
            .expect("query row count");
        let metadata_rows: i64 = connection
            .query_row("SELECT COUNT(*) FROM rnc_ingestion_metadata", [], |row| {
                row.get(0)
            })
            .expect("query metadata count");

        assert_eq!(row_count, 2);
        assert_eq!(metadata_rows, 1);

        fs::remove_dir_all(&tmp).expect("cleanup temp dir");
    }

    #[test]
    fn validate_data_accepts_mojibake_legal_name_header() {
        let tmp = std::env::temp_dir().join("pipeline-rust-mojibake-header-test");
        if tmp.exists() {
            fs::remove_dir_all(&tmp).expect("cleanup temp dir");
        }
        fs::create_dir_all(&tmp).expect("create temp dir");

        let csv_path = tmp.join("source.csv");
        fs::write(&csv_path, "RNC,RAZÃ“N SOCIAL\n1,Empresa Uno\n").expect("write source");

        let result = validate_data(&csv_path).expect("validation should pass");
        assert_eq!(result.records.len(), 1);
        assert_eq!(result.records[0].legal_name, "Empresa Uno");

        fs::remove_dir_all(&tmp).expect("cleanup temp dir");
    }
}
