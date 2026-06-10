#include <stdio.h>
#include <emscripten.h>

// Forward declarations from Redis
extern struct redisServer {
    long long proto_max_bulk_len;
    // ... other fields
} server;

EMSCRIPTEN_KEEPALIVE
void debug_proto_max_bulk_len() {
    printf("DEBUG: server.proto_max_bulk_len = %lld\n", server.proto_max_bulk_len);
    printf("DEBUG: Expected value = %lld (512MB)\n", 512ll*1024*1024);
    printf("DEBUG: Values match: %s\n", 
           (server.proto_max_bulk_len == 512ll*1024*1024) ? "YES" : "NO");
}