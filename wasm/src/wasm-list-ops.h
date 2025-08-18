#ifndef WASM_LIST_OPS_H
#define WASM_LIST_OPS_H

#include "server.h"

/* Function declarations for Redis list internals not in headers */
int listTypeReplaceAtIndex(robj *o, int index, robj *value);

/* WASM-safe list command implementations */
void wasm_safe_rpush_command(client *c);
void wasm_safe_lpop_command(client *c);
void wasm_safe_rpop_command(client *c);
void wasm_safe_llen_command(client *c);
void wasm_safe_lindex_command(client *c);
void wasm_safe_lrange_command(client *c);
void wasm_safe_lset_command(client *c);

#endif /* WASM_LIST_OPS_H */