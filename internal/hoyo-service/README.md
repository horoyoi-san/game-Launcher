# Hoyo Control services

Hoyo Control integrations are separated by server implementation:

- `remielle/` contains the existing Remielle service and its catalog, protocol, and save editing code.
- `kafka/` contains the Cecilia/Kafka adapter. It edits player `.bin` files through Cecilia's `print-player` and `pack-player` commands and does not change Cecilia server source.

The Kafka adapter stops the Cecilia executable before changing a UID save, preserves a timestamped backup, and reports that connected players must reconnect. Shared frontend bindings are generated into matching `frontend/bindings/.../internal/hoyo-service/{remielle,kafka}` namespaces.
