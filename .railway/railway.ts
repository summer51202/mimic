import {
  defineRailway,
  github,
  postgres,
  preserve,
  project,
  service,
} from "railway/iac";

const repository = "summer51202/mimic";
const region = "asia-southeast1-eqsg3a";
const environments = ["staging", "production"];

export default defineRailway((context) => {
  const environment = environments.find((name) => context.isEnvironment(name));
  if (!environment) {
    throw new Error(
      `Refusing to configure unknown Railway environment: ${context.environmentName ?? "unset"}`,
    );
  }
  const branch = "main";

  const postgresDatabase = postgres("mimic-postgres", { region });

  const api = service("mimic-api", {
    source: github(repository, { branch, rootDirectory: "/backend" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
      // The backup/restore table list in ops/backup is tied to the backend schema, so an ops-only fix must
      // still redeploy the API.
      watchPatterns: ["/backend/**", "/ops/backup/**"],
    },
    preDeploy: "npm run prisma:migrate:deploy",
    healthcheck: "/api/v1/health/ready",
    healthcheckTimeout: 120,
    regions: { [region]: 1 },
    deploy: {
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 10,
    },
    env: {
      NODE_ENV: "production",
      DATABASE_URL: postgresDatabase.env.DATABASE_URL,
      JWT_ACCESS_SECRET: preserve(),
      JWT_REFRESH_SECRET: preserve(),
      MIMIC_BACKEND_REVISION: "${{RAILWAY_GIT_COMMIT_SHA}}",
      MIMIC_ENVIRONMENT: environment,
      MIMIC_EXPECTED_MIGRATION: "20260715125137_init",
      MIMIC_SENTRY_DSN: preserve(),
      CORS_ORIGIN: preserve(),
    },
  });

  const web = service("mimic-web", {
    source: github(repository, { branch, rootDirectory: "/web" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.railway",
      watchPatterns: ["/web/**"],
    },
    healthcheck: "/api/health/ready",
    healthcheckTimeout: 120,
    regions: { [region]: 1 },
    deploy: {
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 10,
    },
    env: {
      NODE_ENV: "production",
      MIMIC_API_BASE_URL:
        "http://${{mimic-api.RAILWAY_PRIVATE_DOMAIN}}:8080/api/v1",
      MIMIC_COOKIE_SECURE: "true",
      MIMIC_ENVIRONMENT: environment,
      MIMIC_WEB_REVISION: "${{RAILWAY_GIT_COMMIT_SHA}}",
      MIMIC_SENTRY_DSN: preserve(),
      NEXT_PUBLIC_MIMIC_ENVIRONMENT: environment,
      NEXT_PUBLIC_MIMIC_SENTRY_DSN: preserve(),
      SENTRY_ORG: preserve(),
      SENTRY_PROJECT: preserve(),
    },
  });

  return project("Mimic", {
    environments,
    resources: [postgresDatabase, api, web],
  });
});
