#ifndef WASM_OBJECT_COMPAT_H
#define WASM_OBJECT_COMPAT_H

#include "server.h"
#include "sds.h"
#include "dict.h"
#include "wasm-memory-management.h"
#include <stdint.h>
#include <stdbool.h>

/* WASM Object Compatibility Layer
 * 
 * This system provides WASM-compatible object management for Redis data types,
 * ensuring proper alignment and memory management to fix dict.c pointer issues.
 */

/* Object alignment requirements for WASM */
#define WASM_ROBJ_ALIGNMENT 8        /* Redis object alignment */
#define WASM_SDS_ALIGNMENT 8         /* SDS string alignment */
#define WASM_DICT_ENTRY_ALIGNMENT 8  /* Dictionary entry alignment (critical for dict.c:162) */

/* Object pool configuration */
#define WASM_ROBJ_POOL_SIZE 1024           /* Pool size for Redis objects */
#define WASM_SDS_POOL_SIZE 2048            /* Pool size for SDS strings */
#define WASM_SDS_POOL_BLOCK_SIZE 128       /* Block size for SDS pool */
#define WASM_DICT_ENTRY_POOL_SIZE 2048     /* Pool size for dict entries */

/* Object statistics */
typedef struct wasmObjectStats {
    size_t total_objects;
    size_t peak_objects;
    size_t alignment_fixes;
    size_t reference_errors;
    size_t robj_pool_used;
    size_t robj_pool_available;
    size_t sds_pool_used;
    size_t sds_pool_available;
    size_t dict_entry_pool_used;
    size_t dict_entry_pool_available;
} wasmObjectStats;

/* Object manager structure */
typedef struct wasmObjectManager {
    wasmMemoryPool *robj_pool;
    wasmMemoryPool *sds_pool;
    wasmMemoryPool *dict_entry_pool;
    size_t total_objects;
    size_t peak_objects;
    size_t alignment_fixes;
    size_t reference_errors;
} wasmObjectManager;

/* Core object management functions */
void wasm_object_manager_init(void);
void wasm_object_manager_cleanup(void);

/* Alignment utilities are defined in wasm-memory-management.h */

/* WASM-compatible Redis object functions */
robj* wasm_createObject(int type, void *ptr);
void wasm_freeObject(robj *o);
bool wasm_validate_object(robj *o);

/* WASM-compatible SDS functions */
sds wasm_create_sds(const char *init, size_t initlen);
void wasm_free_sds(sds s);

/* WASM-compatible dictionary functions */
dictEntry* wasm_alloc_dict_entry(void);
void wasm_free_dict_entry(dictEntry *entry);

/* Statistics and monitoring */
wasmObjectStats wasm_get_object_stats(void);
void wasm_print_object_stats(void);
void wasm_export_object_stats(void);

/* Compatibility macros for Redis core */
#ifdef REDIS_WASM_OBJECT_COMPAT

/* Override Redis object creation/destruction */
#define createObject(type, ptr) wasm_createObject(type, ptr)
#define decrRefCount(o) wasm_freeObject(o)
#define incrRefCount(o) do { \
    if (wasm_validate_object(o)) { \
        (o)->refcount++; \
    } \
} while(0)

/* Override SDS functions */
#define sdsnew(init) wasm_create_sds(init, init ? strlen(init) : 0)
#define sdsempty() wasm_create_sds("", 0)
#define sdsfree(s) wasm_free_sds(s)

/* Override dictionary entry allocation */
#define dictEntryAlloc() wasm_alloc_dict_entry()
#define dictEntryFree(entry) wasm_free_dict_entry(entry)

#endif /* REDIS_WASM_OBJECT_COMPAT */

/* Constants for object types (ensure compatibility) */
#ifndef OBJ_TYPE_MAX
#define OBJ_TYPE_MAX 10
#endif

#ifndef OBJ_REFCOUNT_MAX
#define OBJ_REFCOUNT_MAX ((1 << OBJ_REFCOUNT_BITS) - 1)
#endif

#endif /* WASM_OBJECT_COMPAT_H */