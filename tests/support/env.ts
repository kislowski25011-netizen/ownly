/** Runs before the integration tests, so modules that check the configuration on import find it. */
process.loadEnvFile(".env.local");
