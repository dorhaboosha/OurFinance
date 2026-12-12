// Runs PostgreSQL's own tools (pg_dump, pg_restore, psql) in Docker for db:backup and
// db:restore, so nothing has to be installed, and checks Neon's certificate on the way.

import { spawn } from "node:child_process";
import { rootCertificates } from "node:tls";
import "dotenv/config";

// The tools must be at least as new as the server: the Neon project runs Postgres 16, like
// the local database (docker-compose.yml). Raise both if Neon's version is raised.
const IMAGE = "postgres:16";

/**
 * The database URL in the environment variable `name`, ready for the tools in Docker. Exits
 * with a message (never the URL: it holds the password) if it's missing or not a URL.
 */
export function databaseUrl(name, help) {
  const raw = process.env[name];
  if (!raw) {
    console.error(`${name} is not set (${help}).`);
    process.exit(1);
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    console.error(`${name} is not a valid postgresql:// URL.`);
    process.exit(1);
  }
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    // The local Docker database (to try a backup and a restore out): from inside a
    // container, the computer itself is host.docker.internal.
    url.hostname = "host.docker.internal";
  } else {
    // Neon: always check its certificate and its name, whatever sslmode the URL has.
    url.searchParams.set("sslmode", "verify-full");
  }
  // Prisma's migration engine needs sslaccept=strict in DIRECT_URL; these tools refuse it.
  url.searchParams.delete("sslaccept");
  return url.href;
}

/**
 * Runs `command` (a shell command) in the postgres image, with the database URL in the
 * environment variable `name`, passed by name only so it never shows in a command line.
 * The image has no list of certificate authorities, so the tools get Node's (Mozilla's),
 * through standard input, in PGSSLROOTCERT. `mount` is an optional host folder, read-only.
 */
export function runInDocker(command, { name, url, mount, stdout = "inherit" }) {
  const args = ["run", "--rm", "-i", "-e", name];
  if (mount) args.push("--mount", `type=bind,source=${mount.from},target=${mount.to},readonly`);
  args.push(
    IMAGE,
    "sh",
    "-c",
    `cat > /tmp/roots.pem || exit 1\nexport PGSSLROOTCERT=/tmp/roots.pem\n${command}`,
  );
  const child = spawn("docker", args, {
    env: { ...process.env, [name]: url },
    stdio: ["pipe", stdout, "inherit"],
  });
  // If the container ends before reading them (Docker not running, say), the write fails:
  // reported as the child's error, so the caller cleans up as for any other failure.
  child.stdin.on("error", (error) => child.emit("error", error));
  child.stdin.end(rootCertificates.join("\n"));
  return child;
}
