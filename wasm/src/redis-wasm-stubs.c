/* Redis WASM Stub Functions
 * This file provides stub implementations for Redis features that are disabled in WASM
 * to eliminate undefined symbol warnings during linking.
 */

#include "redis-wasm-config.h"
#include "../src/server.h"
#include <time.h>

/* Time-related stub functions - needed to fix test failures */
void nolocks_localtime(struct tm *tmp, time_t t, time_t tz, int dst) {
    /* Convert time_t to struct tm using standard localtime */
    struct tm *result = localtime(&t);
    if (result && tmp) {
        *tmp = *result;
    }
}

/* Replication-related stub functions */
void replconfCommand(client *c) {
    addReplyError(c, "Replication not supported in WASM");
}

void replicaofCommand(client *c) {
    addReplyError(c, "Replication not supported in WASM");
}

void replicationCacheMaster(client *c) {
    /* No-op in WASM */
}

int replicationCheckHasMainChannel(client *slave) {
    return 0;
}

void replicationFeedMonitors(client *c, list *monitors, int dictid, robj **argv, int argc) {
    /* No-op in WASM */
}

void replicationFeedSlaves(list *slaves, int dictid, robj **argv, int argc) {
    /* No-op in WASM */
}

void replicationFeedStreamFromMasterStream(char *buf, size_t buflen) {
    /* No-op in WASM */
}

char *replicationGetSlaveName(client *c) {
    return NULL;
}

void replicationHandleMasterDisconnection(void) {
    /* No-op in WASM */
}

unsigned long replicationLogicalReplicaCount(void) {
    return 0;
}

/* Persistence-related stub functions */
void saveCommand(client *c) {
    addReplyError(c, "Persistence not supported in WASM");
}

void restoreCommand(client *c) {
    addReplyError(c, "Persistence not supported in WASM");
}

/* Script-related stub functions */
void scriptCommand(client *c) {
    addReplyError(c, "Scripting not supported in WASM");
}

int scriptIsEval(void) {
    return 0;
}

int scriptIsTimedout(void) {
    return 0;
}

/* Sentinel-related stub functions */
void sentinelCommand(client *c) {
    addReplyError(c, "Sentinel not supported in WASM");
}

void sentinelInfoCommand(client *c) {
    addReplyError(c, "Sentinel not supported in WASM");
}

/* Pub/Sub-related stub functions */
void subscribeCommand(client *c) {
    addReplyError(c, "Pub/Sub not supported in WASM");
}

void unsubscribeCommand(client *c) {
    addReplyError(c, "Pub/Sub not supported in WASM");
}

void ssubscribeCommand(client *c) {
    addReplyError(c, "Pub/Sub not supported in WASM");
}

void sunsubscribeCommand(client *c) {
    addReplyError(c, "Pub/Sub not supported in WASM");
}

void spublishCommand(client *c) {
    addReplyError(c, "Pub/Sub not supported in WASM");
}

/* IO Thread-related stub functions */
void resumeAllIOThreads(void) {
    /* No-op in WASM */
}

void resumeIOThread(int id) {
    /* No-op in WASM */
}

void unbindClientFromIOThreadEventLoop(client *c) {
    /* No-op in WASM */
}

/* Blocking operations stub functions */
void unblockClient(client *c, int queue_for_reprocessing) {
    /* No-op in WASM */
}

void unblockClientOnError(client *c, const char *err_str) {
    /* No-op in WASM */
}

void unblockClientOnTimeout(client *c) {
    /* No-op in WASM */
}

void updateStatsOnUnblock(client *c, long blocked_us, long reply_us, int had_errors) {
    /* No-op in WASM */
}

void replyToClientsBlockedOnShutdown(void) {
    /* No-op in WASM */
}

/* Wait operations stub functions */
void waitCommand(client *c) {
    addReplyError(c, "Wait operations not supported in WASM");
}

void waitaofCommand(client *c) {
    addReplyError(c, "Wait operations not supported in WASM");
}

/* Role and sync stub functions */
void roleCommand(client *c) {
    addReplyError(c, "Role command not supported in WASM");
}

void syncCommand(client *c) {
    addReplyError(c, "Sync operations not supported in WASM");
}

/* Tracking-related stub functions */
uint64_t trackingGetTotalItems(void) {
    return 0;
}

uint64_t trackingGetTotalKeys(void) {
    return 0;
}

uint64_t trackingGetTotalPrefixes(void) {
    return 0;
}

void trackingHandlePendingKeyInvalidations(void) {
    /* No-op in WASM */
}

void trackingInvalidateKeysOnFlush(int dbid) {
    /* No-op in WASM */
}

void trackingRememberKeys(client *tracking, client *exec) {
    /* No-op in WASM */
}

/* Pub/Sub client management stub functions */
void unmarkClientAsPubSub(client *c) {
    /* No-op in WASM */
}

/* Slowlog stub functions */
void slowlogCommand(client *c) {
    addReplyError(c, "Slowlog not supported in WASM");
}

void slowlogPushEntryIfNeeded(client *c, robj **argv, int argc, long long duration) {
    /* No-op in WASM */
    UNUSED(c);
    UNUSED(argv);
    UNUSED(argc);
    UNUSED(duration);
}

/* AOF-related stub functions */
void updateCurIncrAofEndOffset(void) {
    /* No-op in WASM */
}

/* Logging stub functions */
void serverLogHexDump(int level, char *descr, void *value, size_t len) {
    /* No-op in WASM */
}

/* Debugging stub functions */
void showLatestBacklog(void) {
    /* No-op in WASM */
}

/* SHA256 stub functions - not used in basic WASM operations */
void sha256_init(void *ctx) {
    /* No-op in WASM */
}

void sha256_update(void *ctx, const void *data, unsigned long len) {
    /* No-op in WASM */
}

void sha256_final(unsigned char *digest, void *ctx) {
    /* No-op in WASM */
}