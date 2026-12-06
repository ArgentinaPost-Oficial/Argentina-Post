CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, bio text NOT NULL DEFAULT '', avatar smallint NOT NULL DEFAULT 0,
 photo uuid, recovery_hash text UNIQUE, moderator boolean NOT NULL DEFAULT false, demo boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now(), seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (hash text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS credentials (id text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, public_key bytea NOT NULL, counter bigint NOT NULL DEFAULT 0, transports jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS challenges (id text PRIMARY KEY, owner uuid REFERENCES accounts ON DELETE CASCADE, challenge text NOT NULL, origin text NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS rate_buckets (id text PRIMARY KEY, hits integer NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS topics (category text NOT NULL, name text NOT NULL, PRIMARY KEY(category,name));
CREATE TABLE IF NOT EXISTS articles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES accounts,
 slug text UNIQUE, draft jsonb NOT NULL, seq integer NOT NULL DEFAULT 0, live uuid, first_published timestamptz,
 updated timestamptz NOT NULL DEFAULT now(), hidden boolean NOT NULL DEFAULT false, demo boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article uuid NOT NULL REFERENCES articles ON DELETE CASCADE, payload jsonb NOT NULL,
 category text NOT NULL, topic text NOT NULL, created timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(category,topic) REFERENCES topics(category,name)
);
CREATE INDEX IF NOT EXISTS articles_owner ON articles(owner,updated DESC);
CREATE INDEX IF NOT EXISTS revisions_article ON revisions(article,created DESC);
CREATE INDEX IF NOT EXISTS revisions_category ON revisions(category);
CREATE TABLE IF NOT EXISTS assets (
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts, kind text NOT NULL, status text NOT NULL, storage_key text NOT NULL, mime text NOT NULL, size bigint NOT NULL DEFAULT 0, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS revision_media (revision uuid NOT NULL REFERENCES revisions ON DELETE CASCADE, asset uuid NOT NULL REFERENCES assets, PRIMARY KEY(revision,asset));
CREATE INDEX IF NOT EXISTS media_access ON revision_media(asset);
CREATE TABLE IF NOT EXISTS likes (owner uuid NOT NULL REFERENCES accounts, article uuid NOT NULL REFERENCES articles ON DELETE CASCADE, PRIMARY KEY(owner,article));
CREATE INDEX IF NOT EXISTS likes_article ON likes(article);
CREATE TABLE IF NOT EXISTS follows (reader uuid NOT NULL REFERENCES accounts, author uuid NOT NULL REFERENCES accounts, since timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(reader,author), CHECK(reader<>author));
CREATE TABLE IF NOT EXISTS jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES accounts, kind text NOT NULL, target text NOT NULL, state text NOT NULL DEFAULT 'queued', attempts int NOT NULL DEFAULT 0, available timestamptz NOT NULL DEFAULT now(), result jsonb, error text, created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS jobs_pick ON jobs(state,available);
CREATE TABLE IF NOT EXISTS reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article uuid NOT NULL REFERENCES articles ON DELETE CASCADE, reporter uuid NOT NULL REFERENCES accounts, reason text NOT NULL, state text NOT NULL DEFAULT 'open', created timestamptz NOT NULL DEFAULT now(), UNIQUE(article,reporter));
CREATE TABLE IF NOT EXISTS visitor_likes (
 owner text NOT NULL, article uuid NOT NULL REFERENCES articles ON DELETE CASCADE,
 PRIMARY KEY(owner,article)
);
CREATE INDEX IF NOT EXISTS visitor_likes_article ON visitor_likes(article);
CREATE OR REPLACE VIEW publication_likes AS
 SELECT article FROM likes UNION ALL SELECT article FROM visitor_likes;
