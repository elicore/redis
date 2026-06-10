#ifndef __WASM_MEMORY_DEBUG_H
#define __WASM_MEMORY_DEBUG_H

#ifdef __EMSCRIPTEN__

/* WASM memory debug functions */
long long wasm_get_proto_max_bulk_len(void);
int wasm_debug_hash_encoding(void);
void wasm_debug_server_config(void);
void wasm_force_config_init(void);
int wasm_test_hash_operations(void);

#endif /* __EMSCRIPTEN__ */

#endif /* __WASM_MEMORY_DEBUG_H */