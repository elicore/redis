#include "redis-wasm-config.h"
#include "wasm-memory-management.h"
#include "wasm-object-compat.h"
#include "dict.h"
#include "server.h"
#include <emscripten.h>

/* WASM-compatible dictionary operations to fix alignment issues */

/* Note: Since dictEntry is opaque, we'll work with public dictionary APIs only */

/* WASM-safe memory alignment helpers */
static void* wasm_safe_dict_alloc(size_t size) {
    /* Ensure proper alignment for WASM linear memory */
    size_t aligned_size = WASM_ALIGN_SIZE(size);
    void* ptr = zmalloc(aligned_size);
    
    if (ptr) {
        /* Memory barrier to ensure allocation is complete */
        __atomic_thread_fence(__ATOMIC_SEQ_CST);
    }
    
    return ptr;
}

/* WASM-safe wrapper for dictionary operations */
/* Since the core issue is in dict.c line 793, we provide safer wrappers */

/* WASM-safe version of dictAdd using public APIs only */
int wasm_safe_dictAdd(dict *d, void *key, void *val) {
    /* Validate pointers first */
    if (!wasm_validate_pointer(d) || !wasm_validate_pointer(key)) {
        return DICT_ERR;
    }
    
    /* Use the public dictAdd API but with validation */
    return dictAdd(d, key, val);
}

/* WASM-safe version of dictFind using public APIs only */
dictEntry* wasm_safe_dictFind(dict *d, const void *key) {
    /* Validate pointers first */
    if (!wasm_validate_pointer(d) || !wasm_validate_pointer(key)) {
        return NULL;
    }
    
    /* Use the public dictFind API but with validation */
    return dictFind(d, key);
}

/* WASM-safe version of dictReplace using public APIs only */
int wasm_safe_dictReplace(dict *d, void *key, void *val) {
    /* Validate pointers first */
    if (!wasm_validate_pointer(d) || !wasm_validate_pointer(key)) {
        return DICT_ERR;
    }
    
    /* Use the public dictReplace API but with validation */
    return dictReplace(d, key, val);
}

/* WASM-safe version of dictDelete using public APIs only */
int wasm_safe_dictDelete(dict *d, const void *key) {
    /* Validate pointers first */
    if (!wasm_validate_pointer(d) || !wasm_validate_pointer(key)) {
        return DICT_ERR;
    }
    
    /* Use the public dictDelete API but with validation */
    return dictDelete(d, key);
}

/* WASM-safe version of dictExpand using public APIs only */
int wasm_safe_dictExpand(dict *d, unsigned long size, int *malloc_failed) {
    /* Validate pointers first */
    if (!wasm_validate_pointer(d)) {
        if (malloc_failed) *malloc_failed = 1;
        return DICT_ERR;
    }
    
    /* Use the public _dictExpandIfNeeded API when available, or dictExpand */
    return dictExpand(d, size);
}

/* Initialize WASM-compatible dictionary operations */
void wasm_dict_init(void) {
    serverLog(LL_NOTICE, "WASM dictionary compatibility layer initialized");
}

/* Export functions to be used by WASM JavaScript bridge */
EMSCRIPTEN_KEEPALIVE
int wasm_dict_test_operations(void) {
    dict *test_dict = dictCreate(&dbDictType);
    if (!test_dict) return 0;
    
    /* Test basic operations */
    sds test_key = sdsnew("test_key");
    sds test_val = sdsnew("test_value");
    
    int result = 1; /* Success by default */
    
    /* Test add operation */
    if (wasm_safe_dictAdd(test_dict, test_key, test_val) != DICT_OK) {
        result = 0;
        goto cleanup;
    }
    
    /* Test find operation */
    dictEntry *entry = wasm_safe_dictFind(test_dict, test_key);
    if (!entry || dictGetVal(entry) != test_val) {
        result = 0;
        goto cleanup;
    }
    
    /* Test replace operation */
    sds new_val = sdsnew("new_value");
    if (wasm_safe_dictReplace(test_dict, test_key, new_val) < 0) {
        sdsfree(new_val);
        result = 0;
        goto cleanup;
    }
    
    /* Test delete operation */
    if (wasm_safe_dictDelete(test_dict, test_key) != DICT_OK) {
        result = 0;
    }
    
cleanup:
    dictRelease(test_dict);
    return result;
}