import React, { useState } from "react";
import { Box } from "ink";
import { hasValidDatabase } from "../../../config.js";
import { MainScreen } from "./screens/MainScreen.js";
import { SetupScreen } from "./screens/SetupScreen.js";

export const App: React.FC = () => {
  const [dbReady, setDbReady] = useState(hasValidDatabase());

  return (
    <Box flexDirection="column">
      {!dbReady ? (
        <SetupScreen onDone={() => setDbReady(true)} />
      ) : (
        <MainScreen />
      )}
    </Box>
  );
};
