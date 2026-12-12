CREATE TABLE IF NOT EXISTS users (
 id serial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, role text NOT NULL CHECK(role IN ('Администратор','Менеджер','Наблюдатель')), photo int, password text, phone text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
 token text PRIMARY KEY, user_id int REFERENCES users(id), expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
 id serial PRIMARY KEY, name text NOT NULL, contact text NOT NULL, email text NOT NULL, phone text NOT NULL,
 segment text NOT NULL, notes text NOT NULL DEFAULT '', created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tickets (
 id serial PRIMARY KEY, title text NOT NULL, description text NOT NULL, client int NOT NULL REFERENCES clients(id),
 assignee int REFERENCES users(id), status text NOT NULL, priority text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS events (
 id serial PRIMARY KEY, ticket int REFERENCES tickets(id), actor int REFERENCES users(id),
 kind text NOT NULL, body text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ticket_events ON events(ticket, id);
CREATE TABLE IF NOT EXISTS attachments (
 event int PRIMARY KEY REFERENCES events(id), content bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS reads (
 reader int REFERENCES users(id), event int REFERENCES events(id), PRIMARY KEY(reader,event)
);
