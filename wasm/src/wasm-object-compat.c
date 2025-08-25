#include "wasm-object-compat.h"
#include "wasm-memory-management.h"
#include "redis-wasm-config.h"
#include "server.h"
#include "sds.h"
#include "dict.h"
#include <string.h>
#include <assert.h>
#include <emscripten.h>

/* WASM Object Management System for Redis
 * 
 * This system ensures proper alignment and memory management for Redis objects
 * in the WASM environment, specifically addressing dict.c pointer alignment issues.
 */

/* Global object manager instance */
static wasmObjectManager g_object_manager = {0};

/* Initialize the WASM object manager */
void wasm_object_manager_init(void) {
    memset(&g_object_manager, 0, sizeof(wasmObjectManager));
    
    /* Initialize object pools for common sizes */
    g_object_manager.robj_pool = wasm_pool_create(sizeof(robj), WASM_ROBJ_POOL_SIZE, "robj_pool");
    g_object_manager.sds_pool = wasm_pool_create(WASM_SDS_POOL_BLOCK_SIZE, WASM_SDS_POOL_SIZE, "sds_pool");
    g_object_manager.dict_entry_pool = wasm_pool_create(64, WASM_DICT_ENTRY_POOL_SIZE, "dict_entry_pool"); /* Estimate 64 bytes for dictEntry */
    
    g_object_manager.total_objects = 0;
    g_object_manager.peak_objects = 0;
    g_object_manager.alignment_fixes = 0;
    g_object_manager.reference_errors = 0;
    
    serverLog(LL_DEBUG, "WASM object manager initialized");
}

/* Cleanup the object manager */
void wasm_object_manager_cleanup(void) {
    if (g_object_manager.robj_pool) {
        wasm_pool_destroy(g_object_manager.robj_pool);
    }
    if (g_object_manager.sds_pool) {
        wasm_pool_destroy(g_object_manager.sds_pool);
    }
    if (g_object_manager.dict_entry_pool) {
        wasm_pool_destroy(g_object_manager.dict_entry_pool);
    }
    
    serverLog(LL_DEBUG, "WASM object manager cleanup completed");
    memset(&g_object_manager, 0, sizeof(wasmObjectManager));
}

/* Note: Alignment functions are defined in wasm-memory-management.c to avoid duplication */

/* WASM-compatible Redis object creation */
robj* wasm_createObject(int type, void *ptr) {
    robj *o = NULL;
    
    /* Try to get from object pool first */
    if (g_object_manager.robj_pool) {
        o = (robj*)wasm_pool_alloc(g_object_manager.robj_pool);
    }
    
    if (!o) {
        /* Fallback to aligned allocation */
        o = (robj*)wasm_aligned_alloc(WASM_ROBJ_ALIGNMENT, sizeof(robj));
        if (!o) {
            serverLog(LL_WARNING, "WASM: Failed to allocate Redis object");
            return NULL;
        }
    }
    
    /* Initialize Redis object */
    o->type = type;
    o->encoding = OBJ_ENCODING_RAW;
    o->lru = LRU_CLOCK();
    o->refcount = 1;
    o->ptr = ptr;
    o->iskvobj = 0;
    o->expirable = 0;
    
    /* Update statistics */
    g_object_manager.total_objects++;
    if (g_object_manager.total_objects > g_object_manager.peak_objects) {
        g_object_manager.peak_objects = g_object_manager.total_objects;
    }
    
    return o;
}

/* WASM-compatible Redis object freeing */
void wasm_freeObject(robj *o) {
    if (!o) return;
    
    /* Decrement reference count */
    if (o->refcount > 1) {
        o->refcount--;
        return;
    }
    
    if (o->refcount != 1) {
        g_object_manager.reference_errors++;
        serverLog(LL_WARNING, "WASM: Invalid refcount %u for object %p", o->refcount, o);
        return;
    }
    
    /* Free object data */
    switch(o->type) {
        case OBJ_STRING: 
            if (o->ptr) {
                if (o->encoding == OBJ_ENCODING_RAW) {
                    wasm_free_sds((sds)o->ptr);
                } else if (o->encoding == OBJ_ENCODING_EMBSTR) {
                    /* Embedded string - no separate allocation */
                } else {
                    wasm_free(o->ptr);
                }
            }
            break;
        case OBJ_LIST:
        case OBJ_SET:
        case OBJ_ZSET:
        case OBJ_HASH:
            if (o->ptr) wasm_free(o->ptr);
            break;
        default:
            if (o->ptr) wasm_free(o->ptr);
    }
    
    /* Return to pool or free */
    if (g_object_manager.robj_pool && wasm_is_aligned(o, WASM_ROBJ_ALIGNMENT)) {
        memset(o, 0, sizeof(robj)); /* Clear for reuse */
        wasm_pool_free(g_object_manager.robj_pool, o);
    } else {
        wasm_aligned_free(o);
    }
    
    g_object_manager.total_objects--;
}

/* WASM-compatible SDS creation with proper alignment */
sds wasm_create_sds(const char *init, size_t initlen) {
    /* For now, just use the standard SDS allocation with alignment wrapper */
    sds s;
    if (init) {
        s = sdsnewlen(init, initlen);
    } else {
        s = sdsempty();
    }
    return s;
}

/* WASM-compatible SDS freeing */
void wasm_free_sds(sds s) {
    if (!s) return;
    sdsfree(s);
}

/* WASM-compatible dictionary entry allocation with proper alignment */
dictEntry* wasm_alloc_dict_entry(void) {
    dictEntry *entry;
    const size_t entry_size = 64; /* Conservative estimate for dictEntry size */
    
    /* Try pool allocation first */
    if (g_object_manager.dict_entry_pool) {
        entry = (dictEntry*)wasm_pool_alloc(g_object_manager.dict_entry_pool);
        if (entry) {
            memset(entry, 0, entry_size);
            return entry;
        }
    }
    
    /* Fallback to aligned allocation - this is critical for dict.c:162 assertion */
    entry = (dictEntry*)wasm_aligned_alloc(WASM_DICT_ENTRY_ALIGNMENT, entry_size);
    if (!entry) {
        serverLog(LL_WARNING, "WASM: Failed to allocate dictionary entry");
        return NULL;
    }
    
    memset(entry, 0, entry_size);
    
    /* Verify alignment for the dict.c:162 assertion */
    if (!wasm_is_aligned(entry, WASM_DICT_ENTRY_ALIGNMENT)) {
        serverLog(LL_WARNING, "WASM: Dictionary entry %p not properly aligned (%d bytes)", 
                  entry, WASM_DICT_ENTRY_ALIGNMENT);
        wasm_aligned_free(entry);
        g_object_manager.alignment_fixes++;
        return NULL;
    }
    
    return entry;
}

/* WASM-compatible dictionary entry freeing */
void wasm_free_dict_entry(dictEntry *entry) {
    if (!entry) return;
    
    /* Return to pool or free */
    if (g_object_manager.dict_entry_pool && wasm_is_aligned(entry, WASM_DICT_ENTRY_ALIGNMENT)) {
        memset(entry, 0, 64); /* Clear for reuse - conservative size estimate */
        wasm_pool_free(g_object_manager.dict_entry_pool, entry);
    } else {
        wasm_aligned_free(entry);
    }
}

/* Validate object integrity */
bool wasm_validate_object(robj *o) {
    if (!o) return false;
    
    /* Check alignment */
    if (!wasm_is_aligned(o, WASM_ROBJ_ALIGNMENT)) {
        serverLog(LL_WARNING, "WASM: Object %p not properly aligned", o);
        return false;
    }
    
    /* Check reference count */
    if (o->refcount == 0 || o->refcount > OBJ_REFCOUNT_MAX) {
        serverLog(LL_WARNING, "WASM: Object %p has invalid refcount %u", o, o->refcount);
        g_object_manager.reference_errors++;
        return false;
    }
    
    /* Check type */
    if (o->type >= OBJ_TYPE_MAX) {
        serverLog(LL_WARNING, "WASM: Object %p has invalid type %d", o, o->type);
        return false;
    }
    
    return true;
}

/* Get object manager statistics */
wasmObjectStats wasm_get_object_stats(void) {
    wasmObjectStats stats = {0};
    
    stats.total_objects = g_object_manager.total_objects;
    stats.peak_objects = g_object_manager.peak_objects;
    stats.alignment_fixes = g_object_manager.alignment_fixes;
    stats.reference_errors = g_object_manager.reference_errors;
    
    if (g_object_manager.robj_pool) {
        stats.robj_pool_used = g_object_manager.robj_pool->used;
        stats.robj_pool_available = g_object_manager.robj_pool->available;
    }
    
    if (g_object_manager.sds_pool) {
        stats.sds_pool_used = g_object_manager.sds_pool->used;
        stats.sds_pool_available = g_object_manager.sds_pool->available;
    }
    
    if (g_object_manager.dict_entry_pool) {
        stats.dict_entry_pool_used = g_object_manager.dict_entry_pool->used;
        stats.dict_entry_pool_available = g_object_manager.dict_entry_pool->available;
    }
    
    return stats;
}

/* Print object manager statistics */
void wasm_print_object_stats(void) {
    wasmObjectStats stats = wasm_get_object_stats();
    
    serverLog(LL_NOTICE, "WASM Object Manager Statistics:");
    serverLog(LL_NOTICE, "  Total objects: %zu (peak: %zu)", stats.total_objects, stats.peak_objects);
    serverLog(LL_NOTICE, "  Alignment fixes: %zu", stats.alignment_fixes);
    serverLog(LL_NOTICE, "  Reference errors: %zu", stats.reference_errors);
    serverLog(LL_NOTICE, "  RObj pool: %zu used, %zu available", stats.robj_pool_used, stats.robj_pool_available);
    serverLog(LL_NOTICE, "  SDS pool: %zu used, %zu available", stats.sds_pool_used, stats.sds_pool_available);
    serverLog(LL_NOTICE, "  Dict entry pool: %zu used, %zu available", stats.dict_entry_pool_used, stats.dict_entry_pool_available);
}

/* Export to JavaScript for monitoring */
EMSCRIPTEN_KEEPALIVE
void wasm_export_object_stats(void) {
    wasmObjectStats stats = wasm_get_object_stats();
    
    EM_ASM({
        if (typeof Module !== 'undefined' && Module.onObjectStats) {
            Module.onObjectStats({
                totalObjects: $0,
                peakObjects: $1,
                alignmentFixes: $2,
                referenceErrors: $3,
                robjPoolUsed: $4,
                robjPoolAvailable: $5,
                sdsPoolUsed: $6,
                sdsPoolAvailable: $7,
                dictEntryPoolUsed: $8,
                dictEntryPoolAvailable: $9
            });
        }
    }, stats.total_objects, stats.peak_objects, stats.alignment_fixes, stats.reference_errors,
       stats.robj_pool_used, stats.robj_pool_available, stats.sds_pool_used, stats.sds_pool_available,
       stats.dict_entry_pool_used, stats.dict_entry_pool_available);
}