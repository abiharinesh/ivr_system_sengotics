-- Drop legacy empty IVR tables (replaced by exotel_interactions and voice_calls)
DROP TABLE IF EXISTS "ivr_call_states" CASCADE;
DROP TABLE IF EXISTS "ivr_poll_inputs" CASCADE;
DROP TABLE IF EXISTS "ivr_service_selections" CASCADE;
DROP TABLE IF EXISTS "ivr_calls" CASCADE;
