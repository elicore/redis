#ifndef WASM_HASH_OPS_H
#define WASM_HASH_OPS_H

#include "server.h"

/* WASM-safe hash command implementations */
void wasm_safe_hgetall_command(client *c);
void wasm_safe_hkeys_command(client *c);
void wasm_safe_hvals_command(client *c);
void wasm_safe_hlen_command(client *c);
void wasm_safe_hexists_command(client *c);
void wasm_safe_hdel_command(client *c);

#endif /* WASM_HASH_OPS_H */