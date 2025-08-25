#ifndef WASM_MEMORY_MANAGEMENT_H
#define WASM_MEMORY_MANAGEMENT_H

#include "server.h"
#include "zmalloc.h"
#include <emscripten.h>
#include <stdint.h>
#include <stdbool.h>

/* WASM Memory Management Configuration */
#define WASM_MEMORY_INITIAL_SIZE (64 * 1024 * 1024)    /* 64MB initial */
#define WASM_MEMORY_WARNING_SIZE (256 * 1024 * 1024)   /* 256MB warning threshold */
#define WASM_MEMORY_CRITICAL_SIZE (512 * 1024 * 1024)  /* 512MB critical threshold */
#define WASM_MEMORY_MAX_SIZE (2ULL * 1024 * 1024 * 1024) /* 2GB absolute maximum */

/* Memory alignment for WASM */
#define WASM_MEMORY_ALIGNMENT 8
#define WASM_ALIGN_SIZE(size) (((size) + WASM_MEMORY_ALIGNMENT - 1) & ~(WASM_MEMORY_ALIGNMENT - 1))

/* Memory pool configuration */
#define WASM_MEMORY_POOL_COUNT 4
#define WASM_SMALL_OBJECT_SIZE 64
#define WASM_MEDIUM_OBJECT_SIZE 256
#define WASM_LARGE_OBJECT_SIZE 1024
#define WASM_POOL_SIZE 1024

/* Memory pressure levels */
typedef enum {
    WASM_MEMORY_PRESSURE_NONE = 0,
    WASM_MEMORY_PRESSURE_LOW = 1,
    WASM_MEMORY_PRESSURE_MEDIUM = 2,
    WASM_MEMORY_PRESSURE_HIGH = 3,
    WASM_MEMORY_PRESSURE_CRITICAL = 4
} wasmMemoryPressureLevel;

/* Eviction policies for memory pressure */
typedef enum {
    WASM_EVICT_NONE = 0,
    WASM_EVICT_NORMAL = 1,
    WASM_EVICT_AGGRESSIVE = 2,
    WASM_EVICT_EMERGENCY = 3
} wasmEvictionMode;

/* Memory statistics structure */
typedef struct wasmMemoryStats {
    size_t total_allocated;
    size_t peak_memory;
    size_t current_objects;
    size_t gc_cycles;
    size_t evictions;
    size_t allocation_failures;
    size_t reference_count_errors;
    size_t alignment_fixes;
    double fragmentation_ratio;
} wasmMemoryStats;

/* Memory allocation tracking entry */
typedef struct wasmMemoryBlock {
    void *ptr;
    size_t size;
    const char *file;
    int line;
    uint64_t timestamp;
    struct wasmMemoryBlock *next;
} wasmMemoryBlock;

/* Memory pool for frequent allocations */
typedef struct wasmMemoryPool {
    void **blocks;
    size_t block_size;
    size_t pool_size;
    size_t available;
    size_t used;
    const char *name;
} wasmMemoryPool;

/* Main memory management context */
typedef struct wasmMemoryManager {
    wasmMemoryStats stats;
    wasmMemoryPressureLevel pressure_level;
    wasmMemoryPool pools[WASM_MEMORY_POOL_COUNT];
    wasmMemoryBlock *allocated_blocks;
    bool debug_mode;
    bool track_allocations;
    void (*pressure_callback)(wasmMemoryPressureLevel level);
} wasmMemoryManager;

/* Global memory manager instance */
extern wasmMemoryManager g_wasm_memory_manager;

/* Core memory management functions */
void wasm_memory_manager_init(void);
void wasm_memory_manager_cleanup(void);

/* WASM-optimized allocators */
void* wasm_malloc(size_t size);
void* wasm_calloc(size_t num, size_t size);
void* wasm_realloc(void *ptr, size_t size);
void wasm_free(void *ptr);

/* Debug allocators with tracking */
void* wasm_malloc_debug(size_t size, const char *file, int line);
void* wasm_calloc_debug(size_t num, size_t size, const char *file, int line);
void* wasm_realloc_debug(void *ptr, size_t size, const char *file, int line);
void wasm_free_debug(void *ptr, const char *file, int line);

/* Memory pool management */
wasmMemoryPool* wasm_pool_create(size_t block_size, size_t pool_size, const char *name);
void* wasm_pool_alloc(wasmMemoryPool *pool);
void wasm_pool_free(wasmMemoryPool *pool, void *ptr);
void wasm_pool_destroy(wasmMemoryPool *pool);

/* Memory pressure handling */
wasmMemoryPressureLevel wasm_check_memory_pressure(void);
void wasm_handle_memory_pressure(wasmMemoryPressureLevel level);
void wasm_trigger_eviction(wasmEvictionMode mode);
void wasm_set_pressure_callback(void (*callback)(wasmMemoryPressureLevel));

/* Memory statistics and monitoring */
wasmMemoryStats wasm_get_memory_stats(void);
size_t wasm_get_used_memory(void);
size_t wasm_get_available_memory(void);
double wasm_get_fragmentation_ratio(void);

/* Memory validation and debugging */
bool wasm_validate_pointer(void *ptr);
bool wasm_check_memory_leaks(void);
void wasm_print_memory_stats(void);
void wasm_dump_allocations(void);

/* Alignment helpers */
void* wasm_aligned_alloc(size_t alignment, size_t size);
void wasm_aligned_free(void* ptr);
bool wasm_is_aligned(void *ptr, size_t alignment);
void* wasm_align_pointer(void *ptr, size_t alignment);

/* Browser integration */
void wasm_setup_browser_memory_monitoring(void);
void wasm_notify_browser_memory_pressure(size_t used, size_t limit);

/* Debug mode controls */
#ifdef REDIS_WASM_DEBUG
#define wasm_malloc(size) wasm_malloc_debug(size, __FILE__, __LINE__)
#define wasm_calloc(num, size) wasm_calloc_debug(num, size, __FILE__, __LINE__)
#define wasm_realloc(ptr, size) wasm_realloc_debug(ptr, size, __FILE__, __LINE__)
#define wasm_free(ptr) wasm_free_debug(ptr, __FILE__, __LINE__)
#endif

/* Redis-compatible allocator functions */
void* wasm_zmalloc(size_t size);
void* wasm_zcalloc(size_t size);
void* wasm_zrealloc(void *ptr, size_t size);
void wasm_zfree(void *ptr);
size_t wasm_zmalloc_size(void *ptr);

/* DISABLED: zmalloc override causes regression - keep Redis's memory management intact */
#define WASM_OVERRIDE_ZMALLOC 0
#ifdef WASM_OVERRIDE_ZMALLOC_DISABLED_FOR_REGRESSION_FIX
#define zmalloc(size) wasm_zmalloc(size)
#define zcalloc(size) wasm_zcalloc(size)
#define zrealloc(ptr, size) wasm_zrealloc(ptr, size)
#define zfree(ptr) wasm_zfree(ptr)
#define zmalloc_size(ptr) wasm_zmalloc_size(ptr)
#endif

#endif /* WASM_MEMORY_MANAGEMENT_H */