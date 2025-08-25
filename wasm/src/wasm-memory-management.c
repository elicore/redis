/*
 * Redis WASM Memory Management Implementation
 * 
 * Provides comprehensive memory allocation, tracking, and safety for WASM environment.
 * Implements memory pools, bounds checking, pressure handling, and browser integration.
 */

#include "wasm-memory-management.h"
#include "wasm-memory-safety.h"
#include "server.h"
#include "zmalloc.h"
#include <emscripten.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <time.h>

/* Global memory manager instance */
wasmMemoryManager g_wasm_memory_manager = {0};

/* Forward declarations */
static void wasm_memory_stats_update(size_t size, int allocating);
static wasmMemoryPressureLevel wasm_calculate_pressure_level(void);

/* ========== Core Memory Management Functions ========== */

void wasm_memory_manager_init(void) {
    memset(&g_wasm_memory_manager, 0, sizeof(wasmMemoryManager));
    
    g_wasm_memory_manager.debug_mode = 1;
    g_wasm_memory_manager.track_allocations = 0; /* Disable tracking for now to avoid overhead */
    g_wasm_memory_manager.pressure_level = WASM_MEMORY_PRESSURE_NONE;
    g_wasm_memory_manager.allocated_blocks = NULL;
    
    /* SIMPLIFIED: Initialize basic stats only, no complex pool management */
    printf("[WASM Memory] Memory manager initialized in safe mode (pools disabled)\n");
}

void wasm_memory_manager_cleanup(void) {
    /* Free any tracked allocations if tracking was enabled */
    wasmMemoryBlock *block = g_wasm_memory_manager.allocated_blocks;
    int leak_count = 0;
    while (block) {
        wasmMemoryBlock *next = block->next;
        leak_count++;
        if (g_wasm_memory_manager.debug_mode) {
            printf("[WASM Memory] Leaked block: %p (%zu bytes) from %s:%d\n", 
                   block->ptr, block->size, block->file, block->line);
        }
        /* Don't free the actual memory - let Redis handle it */
        free(block); /* Free the tracking structure only */
        block = next;
    }
    
    if (leak_count > 0) {
        printf("[WASM Memory] Found %d tracked allocations during cleanup\n", leak_count);
    }
    
    memset(&g_wasm_memory_manager, 0, sizeof(wasmMemoryManager));
    printf("[WASM Memory] Memory manager cleaned up\n");
}

/* ========== WASM-Compatible Redis Allocators ========== */

/* WASM monitoring wrappers - these are now monitoring functions, NOT replacements for Redis zmalloc */
void* wasm_zmalloc(size_t size) {
    /* This function is now for monitoring only - don't call it directly */
    if (size == 0) return NULL;
    
    /* Use standard malloc directly */
    void *ptr = malloc(size);
    if (ptr) {
        wasm_memory_stats_update(size, 1);
    } else {
        g_wasm_memory_manager.stats.allocation_failures++;
    }
    
    return ptr;
}

void* wasm_zcalloc(size_t size) {
    /* Monitoring wrapper only */
    if (size == 0) return NULL;
    void *ptr = calloc(1, size);
    if (ptr) {
        wasm_memory_stats_update(size, 1);
    }
    return ptr;
}

void* wasm_zrealloc(void *ptr, size_t size) {
    /* Monitoring wrapper only */
    if (!ptr) return wasm_zmalloc(size);
    if (size == 0) {
        wasm_zfree(ptr);
        return NULL;
    }
    
    void *new_ptr = realloc(ptr, size);
    return new_ptr;
}

void wasm_zfree(void *ptr) {
    /* Monitoring wrapper only */
    if (!ptr) return;
    free(ptr);
}

size_t wasm_zmalloc_size(void *ptr) {
    /* WASM doesn't have malloc_size - this would break Redis if used as override */
    if (!ptr) return 0;
    return 0; /* Not available in WASM */
}

/* ========== WASM-Optimized Pool Allocators (for internal use) ========== */

void* wasm_malloc(size_t size) {
    /* Simplified WASM allocator - just use standard malloc */
    if (size == 0) return NULL;
    
    void *ptr = malloc(size);
    if (ptr) {
        wasm_memory_stats_update(size, 1);
    }
    return ptr;
}

void* wasm_calloc(size_t num, size_t size) {
    size_t total = num * size;
    void *ptr = calloc(num, size);
    if (ptr) {
        wasm_memory_stats_update(total, 1);
    }
    return ptr;
}

void* wasm_realloc(void *ptr, size_t size) {
    if (!ptr) return wasm_malloc(size);
    if (size == 0) {
        wasm_free(ptr);
        return NULL;
    }
    
    void *new_ptr = realloc(ptr, size);
    return new_ptr;
}

void wasm_free(void *ptr) {
    if (!ptr) return;
    free(ptr);
}

/* ========== Debug Allocators with Tracking ========== */

void* wasm_malloc_debug(size_t size, const char *file, int line) {
    void *ptr = wasm_malloc(size);
    if (ptr && g_wasm_memory_manager.track_allocations) {
        wasmMemoryBlock *block = zmalloc(sizeof(wasmMemoryBlock));
        if (block) {
            block->ptr = ptr;
            block->size = size;
            block->file = file;
            block->line = line;
            block->timestamp = time(NULL);
            block->next = g_wasm_memory_manager.allocated_blocks;
            g_wasm_memory_manager.allocated_blocks = block;
        }
    }
    return ptr;
}

void* wasm_calloc_debug(size_t num, size_t size, const char *file, int line) {
    void *ptr = wasm_calloc(num, size);
    if (ptr && g_wasm_memory_manager.track_allocations) {
        wasmMemoryBlock *block = zmalloc(sizeof(wasmMemoryBlock));
        if (block) {
            block->ptr = ptr;
            block->size = num * size;
            block->file = file;
            block->line = line;
            block->timestamp = time(NULL);
            block->next = g_wasm_memory_manager.allocated_blocks;
            g_wasm_memory_manager.allocated_blocks = block;
        }
    }
    return ptr;
}

void* wasm_realloc_debug(void *ptr, size_t size, const char *file, int line) {
    /* Remove old tracking entry if it exists */
    if (ptr && g_wasm_memory_manager.track_allocations) {
        wasmMemoryBlock **current = &g_wasm_memory_manager.allocated_blocks;
        while (*current) {
            if ((*current)->ptr == ptr) {
                wasmMemoryBlock *to_remove = *current;
                *current = (*current)->next;
                zfree(to_remove);
                break;
            }
            current = &(*current)->next;
        }
    }
    
    void *new_ptr = wasm_realloc(ptr, size);
    
    /* Add new tracking entry */
    if (new_ptr && g_wasm_memory_manager.track_allocations) {
        wasmMemoryBlock *block = zmalloc(sizeof(wasmMemoryBlock));
        if (block) {
            block->ptr = new_ptr;
            block->size = size;
            block->file = file;
            block->line = line;
            block->timestamp = time(NULL);
            block->next = g_wasm_memory_manager.allocated_blocks;
            g_wasm_memory_manager.allocated_blocks = block;
        }
    }
    
    return new_ptr;
}

void wasm_free_debug(void *ptr, const char *file, int line) {
    if (!ptr) return;
    
    /* Remove tracking entry */
    if (g_wasm_memory_manager.track_allocations) {
        wasmMemoryBlock **current = &g_wasm_memory_manager.allocated_blocks;
        while (*current) {
            if ((*current)->ptr == ptr) {
                wasmMemoryBlock *to_remove = *current;
                *current = (*current)->next;
                zfree(to_remove);
                break;
            }
            current = &(*current)->next;
        }
    }
    
    wasm_free(ptr);
}

/* ========== Memory Pool Management ========== */

wasmMemoryPool* wasm_pool_create(size_t block_size, size_t pool_size, const char *name) {
    wasmMemoryPool *pool = zmalloc(sizeof(wasmMemoryPool));
    if (!pool) return NULL;
    
    pool->block_size = WASM_ALIGN_SIZE(block_size);
    pool->pool_size = pool_size;
    pool->available = pool_size;
    pool->used = 0;
    pool->name = name;
    
    /* Pre-allocate all blocks */
    pool->blocks = zmalloc(pool_size * sizeof(void*));
    if (!pool->blocks) {
        zfree(pool);
        return NULL;
    }
    
    for (size_t i = 0; i < pool_size; i++) {
        pool->blocks[i] = zmalloc(pool->block_size);
        if (!pool->blocks[i]) {
            /* Cleanup on failure */
            for (size_t j = 0; j < i; j++) {
                zfree(pool->blocks[j]);
            }
            zfree(pool->blocks);
            zfree(pool);
            return NULL;
        }
        memset(pool->blocks[i], 0, pool->block_size);
    }
    
    printf("[WASM Memory] Created pool '%s': %zu blocks of %zu bytes\n", 
           name, pool_size, pool->block_size);
    
    return pool;
}

void* wasm_pool_alloc(wasmMemoryPool *pool) {
    if (!pool || pool->available == 0) return NULL;
    
    pool->available--;
    pool->used++;
    return pool->blocks[pool->available];
}

void wasm_pool_free(wasmMemoryPool *pool, void *ptr) {
    if (!pool || !ptr || pool->available >= pool->pool_size) {
        /* Pool full or invalid, use regular free */
        wasm_zfree(ptr);
        return;
    }
    
    /* Verify this pointer actually belongs to this pool */
    bool found = false;
    for (size_t j = pool->available; j < pool->pool_size; j++) {
        if (pool->blocks[j] == ptr) {
            /* Move this block to the available section */
            /* Swap with the first used block */
            if (j != pool->available) {
                pool->blocks[j] = pool->blocks[pool->available];
            }
            pool->blocks[pool->available] = ptr;
            pool->available++;
            pool->used--;
            found = true;
            break;
        }
    }
    
    if (!found) {
        /* Not a pool pointer, use regular free */
        wasm_zfree(ptr);
    }
}

void wasm_pool_destroy(wasmMemoryPool *pool) {
    if (!pool) return;
    
    if (pool->blocks) {
        for (size_t i = 0; i < pool->pool_size; i++) {
            if (pool->blocks[i]) {
                zfree(pool->blocks[i]);  // Use zfree for consistency
            }
        }
        zfree(pool->blocks);
    }
    
    printf("[WASM Memory] Destroyed pool '%s'\n", pool->name ? pool->name : "(unnamed)");
    zfree(pool);
}

/* ========== Memory Pressure Handling ========== */

wasmMemoryPressureLevel wasm_check_memory_pressure(void) {
    size_t used = wasm_get_used_memory();
    size_t warning = WASM_MEMORY_WARNING_SIZE;
    size_t critical = WASM_MEMORY_CRITICAL_SIZE;
    
    if (used >= critical) {
        return WASM_MEMORY_PRESSURE_CRITICAL;
    } else if (used >= warning) {
        return WASM_MEMORY_PRESSURE_HIGH;
    } else if (used >= warning * 0.7) {
        return WASM_MEMORY_PRESSURE_MEDIUM;
    } else if (used >= warning * 0.5) {
        return WASM_MEMORY_PRESSURE_LOW;
    }
    
    return WASM_MEMORY_PRESSURE_NONE;
}

void wasm_handle_memory_pressure(wasmMemoryPressureLevel level) {
    g_wasm_memory_manager.pressure_level = level;
    
    switch (level) {
        case WASM_MEMORY_PRESSURE_LOW:
            /* Gentle cleanup */
            wasm_trigger_eviction(WASM_EVICT_NORMAL);
            break;
            
        case WASM_MEMORY_PRESSURE_MEDIUM:
            /* More aggressive cleanup */
            wasm_trigger_eviction(WASM_EVICT_AGGRESSIVE);
            break;
            
        case WASM_MEMORY_PRESSURE_HIGH:
        case WASM_MEMORY_PRESSURE_CRITICAL:
            /* Emergency cleanup */
            wasm_trigger_eviction(WASM_EVICT_EMERGENCY);
            
            /* Notify browser */
            wasm_notify_browser_memory_pressure(wasm_get_used_memory(), WASM_MEMORY_CRITICAL_SIZE);
            break;
            
        default:
            break;
    }
    
    if (g_wasm_memory_manager.pressure_callback) {
        g_wasm_memory_manager.pressure_callback(level);
    }
}

void wasm_trigger_eviction(wasmEvictionMode mode) {
    /* This would integrate with Redis eviction policies */
    extern struct redisServer server;
    
    if (!server.db) return;
    
    int samples = (mode == WASM_EVICT_EMERGENCY) ? 10 : 5;
    
    /* Trigger Redis memory eviction if configured */
    if (server.maxmemory > 0 && zmalloc_used_memory() > server.maxmemory * 0.8) {
        /* This would call Redis eviction functions */
        /* For now, just update stats */
        g_wasm_memory_manager.stats.evictions++;
    }
}

void wasm_set_pressure_callback(void (*callback)(wasmMemoryPressureLevel)) {
    g_wasm_memory_manager.pressure_callback = callback;
}

/* ========== Memory Statistics and Monitoring ========== */

wasmMemoryStats wasm_get_memory_stats(void) {
    return g_wasm_memory_manager.stats;
}

size_t wasm_get_used_memory(void) {
    /* Get WASM heap usage - simplified to avoid EM_ASM issues */
    size_t wasm_used = 0; /* Disabled for now */
    
    return wasm_used + g_wasm_memory_manager.stats.total_allocated;
}

size_t wasm_get_available_memory(void) {
    size_t max_memory = WASM_MEMORY_MAX_SIZE;
    size_t used = wasm_get_used_memory();
    
    return (used < max_memory) ? (max_memory - used) : 0;
}

double wasm_get_fragmentation_ratio(void) {
    /* Simple fragmentation estimate */
    size_t used = wasm_get_used_memory();
    size_t allocated = g_wasm_memory_manager.stats.total_allocated;
    
    if (allocated == 0) return 0.0;
    
    return (double)used / (double)allocated;
}

/* ========== Memory Validation and Debugging ========== */

bool wasm_validate_pointer(void *ptr) {
    return WASM_IS_VALID_PTR(ptr);
}

bool wasm_check_memory_leaks(void) {
    if (!g_wasm_memory_manager.track_allocations) return false;
    
    int leak_count = 0;
    wasmMemoryBlock *block = g_wasm_memory_manager.allocated_blocks;
    
    while (block) {
        leak_count++;
        if (g_wasm_memory_manager.debug_mode) {
            printf("[WASM Memory] Leak: %p (%zu bytes) from %s:%d\n",
                   block->ptr, block->size, block->file, block->line);
        }
        block = block->next;
    }
    
    if (leak_count > 0) {
        printf("[WASM Memory] Found %d memory leaks\n", leak_count);
    }
    
    return leak_count > 0;
}

void wasm_print_memory_stats(void) {
    wasmMemoryStats stats = g_wasm_memory_manager.stats;
    
    printf("=== WASM Memory Statistics ===\n");
    printf("Total allocated: %zu bytes\n", stats.total_allocated);
    printf("Peak memory: %zu bytes\n", stats.peak_memory);
    printf("Current objects: %zu\n", stats.current_objects);
    printf("GC cycles: %zu\n", stats.gc_cycles);
    printf("Evictions: %zu\n", stats.evictions);
    printf("Allocation failures: %zu\n", stats.allocation_failures);
    printf("Fragmentation ratio: %.2f\n", stats.fragmentation_ratio);
    printf("Pressure level: %d\n", g_wasm_memory_manager.pressure_level);
    
    /* Pool statistics */
    for (int i = 0; i < WASM_MEMORY_POOL_COUNT; i++) {
        wasmMemoryPool *pool = &g_wasm_memory_manager.pools[i];
        printf("Pool '%s': %zu/%zu blocks used\n", 
               pool->name, pool->used, pool->pool_size);
    }
    
    printf("===============================\n");
}

void wasm_dump_allocations(void) {
    if (!g_wasm_memory_manager.track_allocations) {
        printf("[WASM Memory] Allocation tracking is disabled\n");
        return;
    }
    
    printf("=== Active Allocations ===\n");
    wasmMemoryBlock *block = g_wasm_memory_manager.allocated_blocks;
    int count = 0;
    
    while (block) {
        printf("%d: %p (%zu bytes) from %s:%d\n",
               ++count, block->ptr, block->size, block->file, block->line);
        block = block->next;
    }
    
    printf("Total: %d allocations\n", count);
    printf("==========================\n");
}

/* ========== Alignment Helpers ========== */

void* wasm_aligned_alloc(size_t alignment, size_t size) {
    if (alignment == 0 || (alignment & (alignment - 1)) != 0) {
        return NULL; /* Invalid alignment */
    }
    
    /* Allocate extra space for alignment and to store original pointer */
    size_t total_size = size + alignment - 1 + sizeof(void*);
    void *raw_ptr = wasm_malloc(total_size);
    
    if (!raw_ptr) {
        return NULL;
    }
    
    /* Calculate aligned address, leaving space for storing the original pointer */
    uintptr_t raw_addr = (uintptr_t)raw_ptr;
    uintptr_t aligned_addr = (raw_addr + sizeof(void*) + alignment - 1) & ~(alignment - 1);
    void *aligned_ptr = (void*)aligned_addr;
    
    /* Store the original pointer just before the aligned pointer */
    void **ptr_slot = (void**)aligned_ptr - 1;
    *ptr_slot = raw_ptr;
    
    return aligned_ptr;
}

void wasm_aligned_free(void* ptr) {
    if (!ptr) return;
    
    /* Retrieve the original pointer stored just before the aligned pointer */
    void **ptr_slot = (void**)ptr - 1;
    void *raw_ptr = *ptr_slot;
    
    wasm_free(raw_ptr);
}

bool wasm_is_aligned(void *ptr, size_t alignment) {
    if (!ptr || alignment == 0) return false;
    return ((uintptr_t)ptr & (alignment - 1)) == 0;
}

void* wasm_align_pointer(void *ptr, size_t alignment) {
    if (!ptr || alignment == 0) return ptr;
    
    uintptr_t addr = (uintptr_t)ptr;
    uintptr_t aligned_addr = (addr + alignment - 1) & ~(alignment - 1);
    return (void*)aligned_addr;
}

/* ========== Browser Integration ========== */

void wasm_setup_browser_memory_monitoring(void) {
    /* This would set up performance observers in JavaScript */
    EM_ASM({
        if (typeof performance !== 'undefined' && performance.memory) {
            console.log('[WASM Memory] Browser memory monitoring available');
        }
    });
}

void wasm_notify_browser_memory_pressure(size_t used, size_t limit) {
    /* Notify JavaScript layer about memory pressure */
    EM_ASM({
        var event = new CustomEvent('wasm-memory-pressure', {
            detail: {
                used: $0,
                limit: $1,
                pressure: 'high'
            }
        });
        if (typeof window !== 'undefined') {
            window.dispatchEvent(event);
        }
    }, used, limit);
}

/* ========== Private Helper Functions ========== */

static void wasm_memory_stats_update(size_t size, int allocating) {
    if (allocating) {
        g_wasm_memory_manager.stats.total_allocated += size;
        g_wasm_memory_manager.stats.current_objects++;
        
        if (g_wasm_memory_manager.stats.total_allocated > g_wasm_memory_manager.stats.peak_memory) {
            g_wasm_memory_manager.stats.peak_memory = g_wasm_memory_manager.stats.total_allocated;
        }
    } else {
        if (g_wasm_memory_manager.stats.total_allocated >= size) {
            g_wasm_memory_manager.stats.total_allocated -= size;
        }
        if (g_wasm_memory_manager.stats.current_objects > 0) {
            g_wasm_memory_manager.stats.current_objects--;
        }
    }
    
    /* Update fragmentation ratio */
    g_wasm_memory_manager.stats.fragmentation_ratio = wasm_get_fragmentation_ratio();
}

/* Calculate memory pressure level based on current usage */
static wasmMemoryPressureLevel wasm_calculate_pressure_level(void) {
    size_t used = g_wasm_memory_manager.stats.total_allocated;
    size_t limit = WASM_DEFAULT_MAX_MEMORY; /* Default 64MB limit */
    
    if (used > limit * 0.90) {
        return WASM_MEMORY_PRESSURE_CRITICAL;
    } else if (used > limit * 0.75) {
        return WASM_MEMORY_PRESSURE_HIGH;
    } else if (used > limit * 0.50) {
        return WASM_MEMORY_PRESSURE_MEDIUM;
    } else {
        return WASM_MEMORY_PRESSURE_NONE;
    }
}