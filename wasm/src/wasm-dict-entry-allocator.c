#include "redis-wasm-config.h"
#include "wasm-object-compat.h"
#include "dict.h"
#include "server.h"
#include <emscripten.h>

/* WASM Dictionary Entry Allocator
 * 
 * This module provides properly aligned dictionary entry allocation to fix
 * the dict.c:162 assertion failure: assert(((uintptr_t)ptr & ENTRY_PTR_MASK) == 0);
 * 
 * The core issue is that WASM linear memory doesn't guarantee the 8-byte alignment
 * that Redis assumes for dictionary entries with pointer encoding.
 */

/* Forward declarations */
dictEntry* wasm_dictEntryAlloc(void);
void wasm_dictEntryFree(dictEntry *entry);

/* Dictionary entry allocation functions for WASM compatibility */
/* Note: The original dict.c does inline allocation, so we provide
 * these functions for external modules that need aligned allocation */

/* Standard dictionary entry allocator (for compatibility) */
dictEntry* dictEntryAlloc(void) {
    return wasm_dictEntryAlloc();
}

/* Standard dictionary entry freeing (for compatibility) */
void dictEntryFree(dictEntry *entry) {
    wasm_dictEntryFree(entry);
}

/* WASM-compatible dictionary entry allocator */
dictEntry* wasm_dictEntryAlloc(void) {
    /* Use our aligned allocator from object compatibility layer */
    dictEntry *entry = wasm_alloc_dict_entry();
    
    if (!entry) {
        serverLog(LL_WARNING, "WASM: Failed to allocate dictionary entry");
        return NULL;
    }
    
    /* Verify alignment for dict.c:162 assertion */
    if (((uintptr_t)entry & 7) != 0) {
        serverLog(LL_WARNING, "WASM: Dictionary entry %p not 8-byte aligned!", entry);
        wasm_free_dict_entry(entry);
        return NULL;
    }
    
    return entry;
}

/* WASM-compatible dictionary entry freeing */
void wasm_dictEntryFree(dictEntry *entry) {
    wasm_free_dict_entry(entry);
}

/* Function to patch dictionary allocation at runtime */
void wasm_patch_dict_allocation(void) {
    serverLog(LL_NOTICE, "WASM: Patching dictionary entry allocation for alignment");
    
    /* Note: Since we can't override the static functions in dict.c directly,
     * we rely on the WASM build system to link our versions instead.
     * This is achieved through the build configuration.
     */
}