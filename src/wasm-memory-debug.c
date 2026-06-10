/* WASM Memory Debug Functions
 * 
 * Debug functions to diagnose memory-related issues in WASM environment
 * including server configuration initialization and object encoding corruption.
 */

#ifdef __EMSCRIPTEN__

#include "server.h"
#include <emscripten.h>

/* Forward declarations for functions we need */
extern int checkStringLength(client *c, long long size, long long append);
extern standardConfig *lookupConfig(sds name);

/* Export debug function to JavaScript for runtime diagnosis */
EMSCRIPTEN_KEEPALIVE
long long wasm_get_proto_max_bulk_len(void) {
    return server.proto_max_bulk_len;
}

/* Export function to check hash object encoding */
EMSCRIPTEN_KEEPALIVE
int wasm_debug_hash_encoding(void) {
    /* Create a test hash object to check encoding */
    robj *hash = createHashObject();
    if (!hash) return -1;
    
    int encoding = hash->encoding;
    
    /* Log the encoding value for debugging */
    serverLog(LL_WARNING, "WASM DEBUG: Created hash object with encoding: %d (should be %d or %d)", 
              encoding, OBJ_ENCODING_LISTPACK, OBJ_ENCODING_LISTPACK_EX);
    
    /* Clean up */
    decrRefCount(hash);
    
    return encoding;
}

/* Export function to validate server config initialization */
EMSCRIPTEN_KEEPALIVE
void wasm_debug_server_config(void) {
    serverLog(LL_WARNING, "WASM DEBUG: server.proto_max_bulk_len = %lld (should be %lld)", 
              server.proto_max_bulk_len, 512LL*1024*1024);
    
    /* Check if the config system is working */
    standardConfig *config = lookupConfig("proto-max-bulk-len");
    if (config) {
        serverLog(LL_WARNING, "WASM DEBUG: Found proto-max-bulk-len config, type=%d", config->type);
    } else {
        serverLog(LL_WARNING, "WASM DEBUG: proto-max-bulk-len config NOT FOUND");
    }
    
    /* Test a simple string operation to see if proto_max_bulk_len is used correctly */
    client *fake_client = createClient(NULL);
    if (fake_client) {
        long long test_size = 1000; /* 1KB - should be well below any reasonable limit */
        int result = checkStringLength(fake_client, test_size, 0);
        serverLog(LL_WARNING, "WASM DEBUG: checkStringLength(%lld, 0) = %d", test_size, result);
        freeClient(fake_client);
    }
}

/* Force initialization of server config values */
EMSCRIPTEN_KEEPALIVE
void wasm_force_config_init(void) {
    /* Manually set proto_max_bulk_len to the correct value if it's wrong */
    if (server.proto_max_bulk_len != 512LL*1024*1024) {
        serverLog(LL_WARNING, "WASM DEBUG: Forcing proto_max_bulk_len from %lld to %lld", 
                  server.proto_max_bulk_len, 512LL*1024*1024);
        server.proto_max_bulk_len = 512LL*1024*1024;
    }
}

/* Test hash operations in WASM environment */
EMSCRIPTEN_KEEPALIVE
int wasm_test_hash_operations(void) {
    robj *hash = createHashObject();
    if (!hash) {
        serverLog(LL_WARNING, "WASM DEBUG: Failed to create hash object");
        return -1;
    }
    
    int initial_encoding = hash->encoding;
    serverLog(LL_WARNING, "WASM DEBUG: Hash created with encoding %d", initial_encoding);
    
    /* Try to add a field-value pair */
    sds field = sdsnew("testfield");
    sds value = sdsnew("testvalue");
    
    int result = hashTypeSet(hash, field, value, HASH_SET_TAKE_FIELD | HASH_SET_TAKE_VALUE);
    
    int final_encoding = hash->encoding;
    serverLog(LL_WARNING, "WASM DEBUG: After hashTypeSet, encoding=%d, result=%d", final_encoding, result);
    
    /* Check if we can retrieve the value */
    unsigned char *retrieved_value;
    size_t vlen;
    long long vll;
    uint64_t expire_time;
    
    int get_result = hashTypeGetValue(hash, field, &retrieved_value, &vlen, &vll, &expire_time);
    if (get_result == C_OK) {
        serverLog(LL_WARNING, "WASM DEBUG: Successfully retrieved hash value");
    } else {
        serverLog(LL_WARNING, "WASM DEBUG: Failed to retrieve hash value, error=%d", get_result);
    }
    
    decrRefCount(hash);
    return (get_result == C_OK) ? 1 : 0;
}

#endif /* __EMSCRIPTEN__ */