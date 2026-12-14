CREATE TABLE IF NOT EXISTS designer.bus_network_versions (user_id integer NOT NULL, revision integer NOT NULL, lines jsonb NOT NULL, published boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,revision));

CREATE TABLE IF NOT EXISTS designer.bus_simulation_state (user_id integer NOT NULL, kind text NOT NULL, revision integer NOT NULL DEFAULT 1, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,kind));
