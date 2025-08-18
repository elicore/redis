#ifndef WASM_MEMORY_SAFETY_H
#define WASM_MEMORY_SAFETY_H

#include "server.h"
#include <stdio.h>

/* WASM Memory Safety Infrastructure */
#define WASM_HEAP_BASE 0
#define WASM_HEAP_MAX (2ULL * 1024 * 1024 * 1024) /* 2GB max */

/* WASM-safe memory access macros - simplified for WASM linear memory */
#define WASM_IS_VALID_PTR(ptr) \
    ((ptr) != NULL && (uintptr_t)(ptr) >= 1024)

/* Safe pointer access with null checking */
#define WASM_SAFE_PTR(ptr) ((ptr) != NULL ? (ptr) : NULL)

#define WASM_SAFE_DEREF(ptr, type, default_val) \
    (WASM_IS_VALID_PTR(ptr) ? *(type*)(ptr) : (default_val))

#define WASM_SAFE_ACCESS(ptr, default_val) \
    (WASM_IS_VALID_PTR(ptr) ? (ptr) : (default_val))

/* WASM-safe dictionary operations */
static inline dictEntry* wasm_safe_dict_next(dictIterator *iter) {
    if (!iter) {
        printf("WASM_SAFE: Null iterator pointer\n");
        return NULL;
    }
    
    dictEntry *de = dictNext(iter);
    if (!WASM_IS_VALID_PTR(de)) {
        printf("WASM_SAFE: Invalid dictionary entry\n");
        return NULL;
    }
    
    return de;
}

static inline void* wasm_safe_dict_get_key(dictEntry *de) {
    if (!WASM_IS_VALID_PTR(de)) {
        printf("WASM_SAFE: Invalid dict entry for key access\n");
        return NULL;
    }
    
    return dictGetKey(de);
}

static inline void* wasm_safe_dict_get_val(dictEntry *de) {
    if (!WASM_IS_VALID_PTR(de)) {
        printf("WASM_SAFE: Invalid dict entry for val access\n");
        return NULL;
    }
    
    return dictGetVal(de);
}

#endif /* WASM_MEMORY_SAFETY_H */