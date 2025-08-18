#ifndef WASM_ZSET_OPS_H
#define WASM_ZSET_OPS_H

#include "redis-wasm-config.h"
#include "wasm-memory-safety.h"

/* Forward declarations */
typedef struct zrange_result_handler zrange_result_handler;

/* Sorted set utility functions (from t_zset.c) */
unsigned char *zzlFind(unsigned char *lp, sds ele, double *score);
unsigned char *zzlDelete(unsigned char *zl, unsigned char *eptr);
unsigned int zzlLength(unsigned char *zl);
void zsetConvertAndExpand(robj *zobj, int encoding, unsigned long cap);
void zsetTypeMaybeConvert(robj *zobj, size_t size_hint);
zskiplistNode *zslUpdateScore(zskiplist *zsl, double curscore, sds ele, double newscore);

/* ZRANGE result handler function types */
typedef void (*zrangeResultBeginFunction)(zrange_result_handler *c, long length);
typedef void (*zrangeResultFinalizeFunction)(zrange_result_handler *c, size_t result_count);
typedef void (*zrangeResultEmitCBufferFunction)(zrange_result_handler *c, const void *p, size_t len, double score);
typedef void (*zrangeResultEmitLongLongFunction)(zrange_result_handler *c, long long ll, double score);

/* ZRANGE consumer types */
typedef enum {
    ZRANGE_CONSUMER_TYPE_CLIENT = 0,
} zrange_consumer_type;

/* ZRANGE result handler structure */
struct zrange_result_handler {
    zrange_consumer_type                 type;
    client                              *client;
    robj                                *dstkey;
    robj                                *dstobj;
    void                                *userdata;
    int                                  withscores;
    int                                  should_emit_array_length;
    zrangeResultBeginFunction            beginResultEmission;
    zrangeResultFinalizeFunction         finalizeResultEmission;
    zrangeResultEmitCBufferFunction      emitResultFromCBuffer;
    zrangeResultEmitLongLongFunction     emitResultFromLongLong;
};

/* WASM-safe skiplist operations */
zskiplistNode* wasm_safe_skiplist_node_access(zskiplistNode *node, const char *operation);
zskiplistNode* wasm_safe_get_element_by_rank(zskiplist *zsl, unsigned long rank);
zskiplistNode* wasm_safe_skiplist_forward(zskiplistNode *node);
zskiplistNode* wasm_safe_skiplist_backward(zskiplistNode *node);
sds wasm_safe_get_skiplist_element(zskiplistNode *node);
double wasm_safe_get_skiplist_score(zskiplistNode *node);

/* WASM-safe skiplist manipulation */
int wasm_safe_zslRandomLevel(void);
zskiplistNode* wasm_safe_zslCreateNode(int level, double score, sds ele);
zskiplistNode* wasm_safe_zslInsert(zskiplist *zsl, double score, sds ele);

/* WASM-safe sorted set operations */
robj* wasm_safe_zset_type_create(size_t size_hint, size_t val_len_hint);
int wasm_safe_zset_add(robj *zobj, double score, sds ele, int in_flags, int *out_flags, double *newscore);

/* ZRANGE result handler functions */
void wasm_zrangeResultHandlerInit(zrange_result_handler *handler, client *client, zrange_consumer_type type);
void wasm_zrangeResultHandlerScoreEmissionEnable(zrange_result_handler *handler);
void wasm_safe_generic_zrange_by_rank_command(zrange_result_handler *handler, robj *zobj, long start, long end, int withscores, int reverse);

/* WASM-safe sorted set command implementations */
void wasm_safe_zadd_command(client *c);
void wasm_safe_zincrby_command(client *c);
void wasm_safe_zrem_command(client *c);
void wasm_safe_zcard_command(client *c);
void wasm_safe_zscore_command(client *c);
void wasm_safe_zrank_command(client *c);
void wasm_safe_zrevrank_command(client *c);
void wasm_safe_zrange_command(client *c);

#endif /* WASM_ZSET_OPS_H */