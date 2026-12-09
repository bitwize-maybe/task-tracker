# Dreams development workspace

On the Linux development host, make the Feature-bearing `localhost/devtools-image:trixie-amd64` available in the local engine. The homelab template requires SSH agent access to the dotfiles repository, staged `~/.ssh/known_hosts`, the filtered Secret Service proxy and the provisioned agent PKI directory. The workspace uses the template's host networking for host-local services; bind development servers to loopback unless LAN access is intended.

1. On a fresh checkout, run `git submodule update --init --recursive` to populate the pinned local Features.
2. Set `DREAMS_DB_PASSWORD` to a unique URL-safe password in the environment of the launching client. Keep it stable for the lifetime of the database volume. Optionally set `DREAMS_DB_PORT` if loopback port 55432 is occupied.
3. Open this folder with **Dev Containers: Reopen in Container**, or run `devcontainer up --workspace-folder .` on the host. This starts the development workspace and PostgreSQL, not the application.

The workspace receives `DATABASE_URL` for Prisma and `psql`. Database data persists in a Compose volume; the development user's home does not survive recreation. Application services, migrations, seeds and production Compose startup are not implemented yet.
