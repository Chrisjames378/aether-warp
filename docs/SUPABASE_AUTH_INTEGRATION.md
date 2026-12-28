# Supabase Auth server verification groundwork

This module provides a fail-closed, server-side Supabase Auth identity lookup for the Aether Warp API. It calls the project's `/auth/v1/user` endpoint with the caller's bearer token and the public publishable key. It does not decode JWTs itself, trust client-supplied IDs, trust editable `user_metadata`, or use a service-role key.

The role resolver reads only trusted `app_metadata.role` / `app_metadata.roles`. The Supabase Auth user endpoint must be configured to populate those fields through a trusted administrative workflow before operator/admin routes can be used. No client can grant itself these roles by editing profile metadata.

## Activation boundary

- This is a tested verification primitive, not yet wired into Express routes or WebSocket upgrades.
- The existing React UI has no Supabase login/session flow. Activating enforcement before adding that flow would break current API interactions.
- API and WebSocket enforcement must be introduced together with frontend session handling and a deliberate role-assignment process.
- The backend must use the existing Supabase project URL and publishable key only; never place a service-role/secret key in browser code.
- Supabase RLS remains the database row-authorization boundary. This API identity layer does not replace RLS.
