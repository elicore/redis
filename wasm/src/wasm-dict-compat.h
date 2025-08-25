#ifndef WASM_DICT_COMPAT_H
#define WASM_DICT_COMPAT_H

#include "dict.h"

/* WASM-compatible dictionary operations to fix alignment issues */

/* Initialize WASM dictionary compatibility layer */
void wasm_dict_init(void);

/* WASM-safe dictionary operations */
int wasm_safe_dictExpand(dict *d, unsigned long size, int *malloc_failed);
int wasm_safe_dictAdd(dict *d, void *key, void *val);
dictEntry* wasm_safe_dictFind(dict *d, const void *key);
int wasm_safe_dictReplace(dict *d, void *key, void *val);
int wasm_safe_dictDelete(dict *d, const void *key);

/* Test function for WASM JavaScript bridge */
int wasm_dict_test_operations(void);

/* Dictionary operation overrides for WASM builds */
#ifdef REDIS_WASM_BUILD
#define dictAdd(d, k, v) wasm_safe_dictAdd(d, k, v)
#define dictFind(d, k) wasm_safe_dictFind(d, k)
#define dictReplace(d, k, v) wasm_safe_dictReplace(d, k, v)
#define dictDelete(d, k) wasm_safe_dictDelete(d, k)
#define dictExpand(d, s) wasm_safe_dictExpand(d, s, NULL)
#endif

#endif /* WASM_DICT_COMPAT_H */