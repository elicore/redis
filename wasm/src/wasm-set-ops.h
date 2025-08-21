#ifndef WASM_SET_OPS_H
#define WASM_SET_OPS_H

#include "server.h"

/* WASM-safe set command implementations */
void wasm_safe_sadd_command(client *c);
void wasm_safe_srem_command(client *c);
void wasm_safe_smembers_command(client *c);
void wasm_safe_sismember_command(client *c);
void wasm_safe_scard_command(client *c);
void wasm_safe_sinter_command(client *c);

#endif /* WASM_SET_OPS_H */