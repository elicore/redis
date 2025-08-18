#include "wasm-zset-ops.h"
#include <math.h>

/* WASM-specific result handler functions */
static void wasm_zrangeResultBeginClient(zrange_result_handler *handler, long length) {
    if (handler->withscores) {
        addReplyArrayLen(handler->client, length * 2);
    } else {
        addReplyArrayLen(handler->client, length);
    }
}

static void wasm_zrangeResultFinalizeClient(zrange_result_handler *handler, size_t result_count) {
    /* Nothing to do for client results */
    UNUSED(handler);
    UNUSED(result_count);
}

static void wasm_zrangeResultEmitCBufferToClient(zrange_result_handler *handler, const void *p, size_t len, double score) {
    addReplyBulkCBuffer(handler->client, p, len);
    if (handler->withscores) {
        addReplyDouble(handler->client, score);
    }
}

static void wasm_zrangeResultEmitLongLongToClient(zrange_result_handler *handler, long long ll, double score) {
    addReplyBulkLongLong(handler->client, ll);
    if (handler->withscores) {
        addReplyDouble(handler->client, score);
    }
}

void wasm_zrangeResultHandlerInit(zrange_result_handler *handler, client *client, zrange_consumer_type type) {
    memset(handler, 0, sizeof(*handler));
    handler->client = client;
    handler->type = type;
    
    switch (type) {
    case ZRANGE_CONSUMER_TYPE_CLIENT:
        handler->beginResultEmission = wasm_zrangeResultBeginClient;
        handler->finalizeResultEmission = wasm_zrangeResultFinalizeClient;
        handler->emitResultFromCBuffer = wasm_zrangeResultEmitCBufferToClient;
        handler->emitResultFromLongLong = wasm_zrangeResultEmitLongLongToClient;
        break;
    default:
        printf("WASM_SAFE: Unsupported result handler type %d\n", type);
        break;
    }
}

void wasm_zrangeResultHandlerScoreEmissionEnable(zrange_result_handler *handler) {
    handler->withscores = 1;
}

/* WASM-safe skiplist operations for sorted sets */
zskiplistNode* wasm_safe_skiplist_node_access(zskiplistNode *node, const char *operation) {
    if (!WASM_IS_VALID_PTR(node)) {
        printf("WASM_SAFE: Invalid skiplist node pointer in %s\n", operation);
        return NULL;
    }
    return node;
}

zskiplistNode* wasm_safe_get_element_by_rank(zskiplist *zsl, unsigned long rank) {
    if (!WASM_IS_VALID_PTR(zsl)) {
        printf("WASM_SAFE: Invalid skiplist pointer in get_element_by_rank\n");
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(zsl->header)) {
        printf("WASM_SAFE: Invalid skiplist header in get_element_by_rank\n");
        return NULL;
    }
    
    if (rank == 0 || rank > zsl->length) {
        printf("WASM_SAFE: Invalid rank %lu (length=%lu) in get_element_by_rank\n", rank, zsl->length);
        return NULL;
    }
    
    zskiplistNode *x = zsl->header;
    unsigned long traversed = 0;
    
    /* Traverse from highest level to lowest with safety checks */
    for (int i = zsl->level - 1; i >= 0; i--) {
        /* Safety check before accessing level array */
        if (!WASM_IS_VALID_PTR(x)) {
            printf("WASM_SAFE: Invalid node during traversal at level %d\n", i);
            return NULL;
        }
        
        /* Check bounds of level array access */
        if (i >= ZSKIPLIST_MAXLEVEL) {
            printf("WASM_SAFE: Level %d exceeds max level %d\n", i, ZSKIPLIST_MAXLEVEL);
            return NULL;
        }
        
        while (x->level[i].forward && (traversed + x->level[i].span) <= rank) {
            /* Safety check before following forward pointer */
            if (!WASM_IS_VALID_PTR(x->level[i].forward)) {
                printf("WASM_SAFE: Invalid forward pointer at level %d\n", i);
                return NULL;
            }
            
            traversed += x->level[i].span;
            x = x->level[i].forward;
            
            /* Additional safety check after following pointer */
            if (!WASM_IS_VALID_PTR(x)) {
                printf("WASM_SAFE: Invalid node after following forward pointer\n");
                return NULL;
            }
        }
        
        if (traversed == rank) {
            return x;
        }
    }
    
    printf("WASM_SAFE: Failed to find element at rank %lu\n", rank);
    return NULL;
}

zskiplistNode* wasm_safe_skiplist_forward(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        printf("WASM_SAFE: Invalid node for forward traversal\n");
        return NULL;
    }
    
    zskiplistNode *next = node->level[0].forward;
    if (!WASM_IS_VALID_PTR(next)) {
        /* End of list is expected, don't log error for NULL */
        return NULL;
    }
    
    return next;
}

zskiplistNode* wasm_safe_skiplist_backward(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        printf("WASM_SAFE: Invalid node for backward traversal\n");
        return NULL;
    }
    
    zskiplistNode *prev = node->backward;
    if (!WASM_IS_VALID_PTR(prev)) {
        /* End of list is expected, don't log error for NULL */
        return NULL;
    }
    
    return prev;
}

sds wasm_safe_get_skiplist_element(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        printf("WASM_SAFE: Invalid node for element access\n");
        return NULL;
    }
    
    sds ele = node->ele;
    if (!WASM_IS_VALID_PTR(ele)) {
        printf("WASM_SAFE: Invalid element pointer in skiplist node\n");
        return NULL;
    }
    
    return ele;
}

double wasm_safe_get_skiplist_score(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        printf("WASM_SAFE: Invalid node for score access\n");
        return 0.0;
    }
    
    return node->score;
}

/* WASM-safe random level generation */
int wasm_safe_zslRandomLevel(void) {
    int level = 1;
    /* Use a simple random level generation that's safe for WASM */
    while ((random() & 0xFFFF) < (ZSKIPLIST_P * 0xFFFF)) {
        level += 1;
        if (level >= ZSKIPLIST_MAXLEVEL) break;
    }
    return (level < ZSKIPLIST_MAXLEVEL) ? level : ZSKIPLIST_MAXLEVEL;
}

/* WASM-safe node creation with memory validation */
zskiplistNode* wasm_safe_zslCreateNode(int level, double score, sds ele) {
    if (level < 1 || level > ZSKIPLIST_MAXLEVEL) {
        printf("WASM_SAFE: Invalid level %d for node creation\n", level);
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(ele)) {
        printf("WASM_SAFE: Invalid element for node creation\n");
        return NULL;
    }
    
    /* Calculate size with overflow protection */
    size_t level_size = level * sizeof(struct zskiplistLevel);
    size_t total_size = sizeof(zskiplistNode) + level_size;
    
    /* Check for overflow */
    if (total_size < sizeof(zskiplistNode) || level_size / sizeof(struct zskiplistLevel) != level) {
        printf("WASM_SAFE: Size calculation overflow in node creation\n");
        return NULL;
    }
    
    zskiplistNode *zn = zmalloc(total_size);
    if (!WASM_IS_VALID_PTR(zn)) {
        printf("WASM_SAFE: Failed to allocate memory for skiplist node\n");
        return NULL;
    }
    
    zn->score = score;
    zn->ele = ele;
    
    /* Initialize level array */
    for (int i = 0; i < level; i++) {
        zn->level[i].forward = NULL;
        zn->level[i].span = 0;
    }
    
    zn->backward = NULL;
    
    printf("WASM_SAFE: Created skiplist node with level %d\n", level);
    return zn;
}

/* WASM-safe skiplist insertion - complete reimplementation for WASM safety */
zskiplistNode* wasm_safe_zslInsert(zskiplist *zsl, double score, sds ele) {
    if (!WASM_IS_VALID_PTR(zsl)) {
        printf("WASM_SAFE: Invalid skiplist pointer in zslInsert\n");
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(ele)) {
        printf("WASM_SAFE: Invalid element string in zslInsert\n");
        return NULL;
    }
    
    if (isnan(score)) {
        printf("WASM_SAFE: NaN score in zslInsert\n");
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(zsl->header)) {
        printf("WASM_SAFE: Invalid skiplist header in zslInsert\n");
        return NULL;
    }
    
    /* Validate skiplist level bounds */
    if (zsl->level < 1 || zsl->level > ZSKIPLIST_MAXLEVEL) {
        printf("WASM_SAFE: Invalid skiplist level %d in zslInsert\n", zsl->level);
        return NULL;
    }
    
    zskiplistNode *update[ZSKIPLIST_MAXLEVEL];
    unsigned long rank[ZSKIPLIST_MAXLEVEL];
    zskiplistNode *x = zsl->header;
    int i, level;
    
    /* WASM-safe traversal to find insertion point */
    for (i = zsl->level - 1; i >= 0; i--) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            printf("WASM_SAFE: Level index %d out of bounds\n", i);
            return NULL;
        }
        
        /* Store rank that is crossed to reach the insert position */
        rank[i] = (i == (zsl->level - 1)) ? 0 : rank[i + 1];
        
        /* WASM-safe forward traversal */
        while (true) {
            if (!WASM_IS_VALID_PTR(x)) {
                printf("WASM_SAFE: Invalid node during traversal at level %d\n", i);
                return NULL;
            }
            
            /* Check bounds before accessing level array */
            if (i >= ZSKIPLIST_MAXLEVEL) {
                printf("WASM_SAFE: Level index exceeds bounds during forward check\n");
                return NULL;
            }
            
            zskiplistNode *forward = x->level[i].forward;
            
            /* If no forward node, we've reached the end of this level */
            if (!forward) {
                break;
            }
            
            if (!WASM_IS_VALID_PTR(forward)) {
                printf("WASM_SAFE: Invalid forward pointer at level %d\n", i);
                return NULL;
            }
            
            if (!WASM_IS_VALID_PTR(forward->ele)) {
                printf("WASM_SAFE: Invalid element in forward node\n");
                return NULL;
            }
            
            /* Compare scores and elements safely */
            if (forward->score < score || 
                (forward->score == score && sdscmp(forward->ele, ele) < 0)) {
                
                rank[i] += x->level[i].span;
                x = forward;
            } else {
                break;
            }
        }
        
        update[i] = x;
    }
    
    /* Generate random level for new node */
    level = wasm_safe_zslRandomLevel();
    if (level < 1 || level > ZSKIPLIST_MAXLEVEL) {
        printf("WASM_SAFE: Invalid random level %d generated\n", level);
        return NULL;
    }
    
    /* Adjust skiplist level if needed */
    if (level > zsl->level) {
        for (i = zsl->level; i < level; i++) {
            if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
                printf("WASM_SAFE: Level adjustment index %d out of bounds\n", i);
                return NULL;
            }
            
            rank[i] = 0;
            update[i] = zsl->header;
            
            if (!WASM_IS_VALID_PTR(zsl->header)) {
                printf("WASM_SAFE: Invalid header during level adjustment\n");
                return NULL;
            }
            
            update[i]->level[i].span = zsl->length;
        }
        zsl->level = level;
    }
    
    /* Create new node with WASM-safe allocation */
    x = wasm_safe_zslCreateNode(level, score, ele);
    if (!WASM_IS_VALID_PTR(x)) {
        printf("WASM_SAFE: Failed to create skiplist node\n");
        return NULL;
    }
    
    /* WASM-safe node insertion */
    for (i = 0; i < level; i++) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            printf("WASM_SAFE: Insert level index %d out of bounds\n", i);
            zfree(x); /* Use zfree instead of zslFreeNode to avoid recursion */
            return NULL;
        }
        
        if (!WASM_IS_VALID_PTR(update[i])) {
            printf("WASM_SAFE: Invalid update node at level %d\n", i);
            zfree(x);
            return NULL;
        }
        
        x->level[i].forward = update[i]->level[i].forward;
        update[i]->level[i].forward = x;
        
        /* Update span covered by update[i] as x is inserted here */
        x->level[i].span = update[i]->level[i].span - (rank[0] - rank[i]);
        update[i]->level[i].span = (rank[0] - rank[i]) + 1;
    }
    
    /* Increment span for untouched levels */
    for (i = level; i < zsl->level; i++) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            continue; /* Skip invalid levels silently */
        }
        
        if (!WASM_IS_VALID_PTR(update[i])) {
            continue; /* Skip invalid update nodes silently */
        }
        
        update[i]->level[i].span++;
    }
    
    /* Set backward pointer safely */
    x->backward = (update[0] == zsl->header) ? NULL : update[0];
    
    /* Update forward node's backward pointer if needed */
    if (WASM_IS_VALID_PTR(x->level[0].forward)) {
        x->level[0].forward->backward = x;
    } else {
        zsl->tail = x;
    }
    
    zsl->length++;
    
    printf("WASM_SAFE: Successfully inserted skiplist node with score %f\n", score);
    return x;
}

/* WASM-safe sorted set object creation */
robj* wasm_safe_zset_type_create(size_t size_hint, size_t val_len_hint) {
    printf("WASM_SAFE: Creating sorted set with size_hint=%zu val_len_hint=%zu\n", size_hint, val_len_hint);
    
    /* Always prefer listpack for small sets in WASM to avoid skiplist complexity */
    if (size_hint <= server.zset_max_listpack_entries &&
        val_len_hint <= server.zset_max_listpack_value) {
        printf("WASM_SAFE: Creating listpack-based sorted set\n");
        return createZsetListpackObject();
    }
    
    printf("WASM_SAFE: Creating skiplist-based sorted set\n");
    robj *zobj = createZsetObject();
    if (!WASM_IS_VALID_PTR(zobj)) {
        printf("WASM_SAFE: Failed to create sorted set object\n");
        return NULL;
    }
    
    zset *zs = zobj->ptr;
    if (!WASM_IS_VALID_PTR(zs)) {
        printf("WASM_SAFE: Invalid zset pointer in created object\n");
        decrRefCount(zobj);
        return NULL;
    }
    
    /* Expand dictionary with safety checks */
    if (WASM_IS_VALID_PTR(zs->dict) && size_hint > 0) {
        dictExpand(zs->dict, size_hint);
    }
    
    return zobj;
}

/* WASM-safe sorted set add with comprehensive memory safety */
int wasm_safe_zset_add(robj *zobj, double score, sds ele, int in_flags, int *out_flags, double *newscore) {
    if (!WASM_IS_VALID_PTR(zobj) || !WASM_IS_VALID_PTR(ele) || !out_flags) {
        printf("WASM_SAFE: Invalid parameters for zset add\n");
        if (out_flags) *out_flags = ZADD_OUT_NAN;
        return 0;
    }
    
    /* Initialize output flags */
    *out_flags = 0;
    
    /* Validate score */
    if (isnan(score)) {
        printf("WASM_SAFE: NaN score provided\n");
        *out_flags = ZADD_OUT_NAN;
        return 0;
    }
    
    /* Parse flags */
    int incr = (in_flags & ZADD_IN_INCR) != 0;
    int nx = (in_flags & ZADD_IN_NX) != 0;
    int xx = (in_flags & ZADD_IN_XX) != 0;
    int gt = (in_flags & ZADD_IN_GT) != 0;
    int lt = (in_flags & ZADD_IN_LT) != 0;
    
    printf("WASM_SAFE: Adding element '%s' with score %f (flags: incr=%d nx=%d xx=%d gt=%d lt=%d)\n", 
           ele, score, incr, nx, xx, gt, lt);
    
    /* Handle listpack encoding with WASM safety */
    if (zobj->encoding == OBJ_ENCODING_LISTPACK) {
        printf("WASM_SAFE: Processing listpack-encoded sorted set\n");
        
        unsigned char *zl = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zl)) {
            printf("WASM_SAFE: Invalid listpack pointer\n");
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        unsigned char *eptr;
        double curscore;
        
        /* Safe search for existing element */
        eptr = zzlFind(zl, ele, &curscore);
        
        if (eptr != NULL) {
            /* Element exists */
            printf("WASM_SAFE: Element exists with score %f\n", curscore);
            
            if (nx) {
                printf("WASM_SAFE: NX flag - element exists, no operation\n");
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (incr) {
                score += curscore;
                if (isnan(score)) {
                    printf("WASM_SAFE: Increment resulted in NaN\n");
                    *out_flags |= ZADD_OUT_NAN;
                    return 0;
                }
                printf("WASM_SAFE: Incremented score to %f\n", score);
            }
            
            /* GT/LT checks */
            if ((lt && score >= curscore) || (gt && score <= curscore)) {
                printf("WASM_SAFE: GT/LT condition failed, no operation\n");
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (newscore) *newscore = score;
            
            /* Update score if changed */
            if (score != curscore) {
                printf("WASM_SAFE: Updating score from %f to %f\n", curscore, score);
                zobj->ptr = zzlDelete(zobj->ptr, eptr);
                zobj->ptr = zzlInsert(zobj->ptr, ele, score);
                *out_flags |= ZADD_OUT_UPDATED;
            }
            return 1;
            
        } else if (!xx) {
            /* Element doesn't exist and xx flag not set */
            printf("WASM_SAFE: Adding new element to listpack\n");
            
            /* Check if we need to convert to skiplist */
            if (zzlLength(zobj->ptr) + 1 > server.zset_max_listpack_entries ||
                sdslen(ele) > server.zset_max_listpack_value ||
                !lpSafeToAdd(zobj->ptr, sdslen(ele))) {
                
                printf("WASM_SAFE: Converting listpack to skiplist due to size limits\n");
                zsetConvertAndExpand(zobj, OBJ_ENCODING_SKIPLIST, zsetLength(zobj) + 1);
                /* Fall through to skiplist handling */
            } else {
                zobj->ptr = zzlInsert(zobj->ptr, ele, score);
                if (newscore) *newscore = score;
                *out_flags |= ZADD_OUT_ADDED;
                printf("WASM_SAFE: Successfully added element to listpack\n");
                return 1;
            }
        } else {
            printf("WASM_SAFE: XX flag set but element doesn't exist\n");
            *out_flags |= ZADD_OUT_NOP;
            return 1;
        }
    }
    
    /* Handle skiplist encoding with WASM safety */
    if (zobj->encoding == OBJ_ENCODING_SKIPLIST) {
        printf("WASM_SAFE: Processing skiplist-encoded sorted set\n");
        
        zset *zs = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zs)) {
            printf("WASM_SAFE: Invalid zset pointer\n");
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        if (!WASM_IS_VALID_PTR(zs->dict) || !WASM_IS_VALID_PTR(zs->zsl)) {
            printf("WASM_SAFE: Invalid zset dict or skiplist pointer\n");
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        dictEntry *de = dictFind(zs->dict, ele);
        
        if (de != NULL) {
            /* Element exists */
            if (nx) {
                printf("WASM_SAFE: NX flag - element exists in skiplist, no operation\n");
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            /* Get current score with safety check */
            double *score_ptr = dictGetVal(de);
            if (!WASM_IS_VALID_PTR(score_ptr)) {
                printf("WASM_SAFE: Invalid score pointer in dictionary\n");
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            double curscore = *score_ptr;
            printf("WASM_SAFE: Element exists in skiplist with score %f\n", curscore);
            
            if (incr) {
                score += curscore;
                if (isnan(score)) {
                    printf("WASM_SAFE: Increment resulted in NaN\n");
                    *out_flags |= ZADD_OUT_NAN;
                    return 0;
                }
            }
            
            /* GT/LT checks */
            if ((lt && score >= curscore) || (gt && score <= curscore)) {
                printf("WASM_SAFE: GT/LT condition failed in skiplist\n");
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (newscore) *newscore = score;
            
            /* Update score if changed */
            if (score != curscore) {
                printf("WASM_SAFE: Updating skiplist score from %f to %f\n", curscore, score);
                zskiplistNode *znode = zslUpdateScore(zs->zsl, curscore, ele, score);
                if (!WASM_IS_VALID_PTR(znode)) {
                    printf("WASM_SAFE: Failed to update skiplist node\n");
                    *out_flags = ZADD_OUT_NAN;
                    return 0;
                }
                
                /* Update dictionary entry */
                dictSetVal(zs->dict, de, &znode->score);
                *out_flags |= ZADD_OUT_UPDATED;
            }
            return 1;
            
        } else if (!xx) {
            /* Element doesn't exist and xx flag not set */
            printf("WASM_SAFE: Adding new element to skiplist\n");
            
            sds ele_copy = sdsdup(ele);
            if (!WASM_IS_VALID_PTR(ele_copy)) {
                printf("WASM_SAFE: Failed to duplicate element string\n");
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            zskiplistNode *znode = wasm_safe_zslInsert(zs->zsl, score, ele_copy);
            if (!WASM_IS_VALID_PTR(znode)) {
                printf("WASM_SAFE: Failed to insert into skiplist\n");
                sdsfree(ele_copy);
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            /* Add to dictionary */
            int dict_result = dictAdd(zs->dict, ele_copy, &znode->score);
            if (dict_result != DICT_OK) {
                printf("WASM_SAFE: Failed to add to dictionary (result=%d)\n", dict_result);
                /* Remove from skiplist since dict failed */
                zslDelete(zs->zsl, score, ele_copy, NULL);
                sdsfree(ele_copy);
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            *out_flags |= ZADD_OUT_ADDED;
            if (newscore) *newscore = score;
            printf("WASM_SAFE: Successfully added element to skiplist\n");
            return 1;
            
        } else {
            printf("WASM_SAFE: XX flag set but element doesn't exist in skiplist\n");
            *out_flags |= ZADD_OUT_NOP;
            return 1;
        }
    }
    
    printf("WASM_SAFE: Unknown sorted set encoding %d\n", zobj->encoding);
    *out_flags = ZADD_OUT_NAN;
    return 0;
}

/* WASM-safe sorted set range by rank implementation */
void wasm_safe_generic_zrange_by_rank_command(zrange_result_handler *handler,
    robj *zobj, long start, long end, int withscores, int reverse) {
    
    if (!handler || !zobj) {
        printf("WASM_SAFE: Invalid parameters for zrange_by_rank\n");
        if (handler) {
            handler->beginResultEmission(handler, 0);
            handler->finalizeResultEmission(handler, 0);
        }
        return;
    }
    
    client *c = handler->client;
    long llen = zsetLength(zobj);
    
    /* Sanitize indexes */
    if (start < 0) start = llen + start;
    if (end < 0) end = llen + end;
    if (start < 0) start = 0;
    
    /* Check for empty range */
    if (start > end || start >= llen) {
        handler->beginResultEmission(handler, 0);
        handler->finalizeResultEmission(handler, 0);
        return;
    }
    
    if (end >= llen) end = llen - 1;
    long rangelen = (end - start) + 1;
    
    printf("WASM_SAFE: ZRANGE start=%ld end=%ld llen=%ld rangelen=%ld reverse=%d\n", 
           start, end, llen, rangelen, reverse);
    
    handler->beginResultEmission(handler, rangelen);
    
    long processed = 0; /* Track actual number of elements processed */
    
    if (zobj->encoding == OBJ_ENCODING_LISTPACK) {
        /* Use standard listpack traversal - should be safe */
        unsigned char *zl = zobj->ptr;
        if (!zl) {
            printf("WASM_SAFE: Null listpack in sorted set\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        unsigned char *eptr, *sptr;
        unsigned char *vstr;
        unsigned int vlen;
        long long vlong;
        double score = 0.0;

        if (reverse)
            eptr = lpSeek(zl, -2 - (2 * start));
        else
            eptr = lpSeek(zl, 2 * start);

        if (!eptr) {
            printf("WASM_SAFE: Failed to seek to start position in listpack\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        sptr = lpNext(zl, eptr);
        if (!sptr) {
            printf("WASM_SAFE: Failed to get score pointer in listpack\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }

        while (rangelen-- > 0 && eptr && sptr) {
            vstr = lpGetValue(eptr, &vlen, &vlong);
            if (!vstr && vlen != 0) {
                printf("WASM_SAFE: Failed to get value from listpack\n");
                break;
            }

            if (withscores) {
                score = zzlGetScore(sptr);
            }

            if (vstr == NULL) {
                handler->emitResultFromLongLong(handler, vlong, score);
            } else {
                handler->emitResultFromCBuffer(handler, vstr, vlen, score);
            }
            
            processed++;

            if (reverse) {
                zzlPrev(zl, &eptr, &sptr);
            } else {
                zzlNext(zl, &eptr, &sptr);
            }
        }
        
        printf("WASM_SAFE: Processed %ld elements from listpack\n", processed);
        
    } else if (zobj->encoding == OBJ_ENCODING_SKIPLIST) {
        /* WASM-safe skiplist traversal */
        zset *zs = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zs)) {
            printf("WASM_SAFE: Invalid zset pointer\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        zskiplist *zsl = zs->zsl;
        if (!WASM_IS_VALID_PTR(zsl)) {
            printf("WASM_SAFE: Invalid skiplist pointer\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        printf("WASM_SAFE: Skiplist length=%lu level=%d\n", zsl->length, zsl->level);
        
        zskiplistNode *ln = NULL;
        
        /* Find starting position with safety checks */
        if (reverse) {
            ln = wasm_safe_skiplist_node_access(zsl->tail, "tail access");
            if (start > 0 && ln) {
                /* For reverse, we want element at position (llen - start) */
                unsigned long target_rank = llen - start;
                ln = wasm_safe_get_element_by_rank(zsl, target_rank);
            }
        } else {
            /* For forward, start from first element if start == 0 */
            if (start == 0) {
                if (WASM_IS_VALID_PTR(zsl->header)) {
                    ln = wasm_safe_skiplist_forward(zsl->header);
                }
            } else {
                /* Get element at rank start+1 (1-based ranking) */
                ln = wasm_safe_get_element_by_rank(zsl, start + 1);
            }
        }
        
        if (!ln) {
            printf("WASM_SAFE: Failed to find starting position for ZRANGE\n");
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        /* Traverse with bounds checking */
        long max_iterations = rangelen + 10; /* Safety limit */
        long iterations = 0;
        
        while (rangelen-- > 0 && ln && iterations < max_iterations) {
            iterations++;
            
            sds ele = wasm_safe_get_skiplist_element(ln);
            if (!ele) {
                printf("WASM_SAFE: Failed to get element at iteration %ld\n", iterations);
                break;
            }
            
            double score = wasm_safe_get_skiplist_score(ln);
            
            handler->emitResultFromCBuffer(handler, ele, sdslen(ele), score);
            processed++;
            
            /* Move to next element with safety checks */
            if (reverse) {
                ln = wasm_safe_skiplist_backward(ln);
            } else {
                ln = wasm_safe_skiplist_forward(ln);
            }
        }
        
        printf("WASM_SAFE: Processed %ld elements from skiplist (iterations: %ld)\n", 
               processed, iterations);
        
        if (iterations >= max_iterations) {
            printf("WASM_SAFE: Hit iteration safety limit\n");
        }
        
    } else {
        printf("WASM_SAFE: Unknown sorted set encoding %d\n", zobj->encoding);
        handler->finalizeResultEmission(handler, 0);
        return;
    }
    
    handler->finalizeResultEmission(handler, processed);
}

/* WASM-safe ZADD command implementation */
void wasm_safe_zadd_command(client *c) {
    if (!c || c->argc < 4 || !c->argv) {
        printf("WASM_SAFE: Invalid ZADD arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR wrong number of arguments for 'zadd' command");
        return;
    }
    
    printf("WASM_SAFE: Processing ZADD command with %d arguments\n", c->argc);
    
    static char *nanerr = "resulting score is not a number (NaN)";
    robj *key = c->argv[1];
    robj *zobj;
    sds ele;
    double score = 0, *scores = NULL;
    int j, elements, ch = 0;
    int scoreidx = 0;
    int flags = ZADD_IN_NONE;
    
    /* Track command results */
    int added = 0;
    int updated = 0;
    int processed = 0;
    
    /* Parse options */
    scoreidx = 2;
    while (scoreidx < c->argc) {
        char *opt = c->argv[scoreidx]->ptr;
        if (!strcasecmp(opt, "nx")) flags |= ZADD_IN_NX;
        else if (!strcasecmp(opt, "xx")) flags |= ZADD_IN_XX;
        else if (!strcasecmp(opt, "ch")) ch = 1;
        else if (!strcasecmp(opt, "incr")) flags |= ZADD_IN_INCR;
        else if (!strcasecmp(opt, "gt")) flags |= ZADD_IN_GT;
        else if (!strcasecmp(opt, "lt")) flags |= ZADD_IN_LT;
        else break;
        scoreidx++;
    }
    
    /* Validate arguments */
    elements = c->argc - scoreidx;
    if (elements % 2 || !elements) {
        printf("WASM_SAFE: Invalid score-element pairs (remaining args=%d)\n", elements);
        addReplyErrorObject(c, shared.syntaxerr);
        return;
    }
    elements /= 2;
    
    printf("WASM_SAFE: Processing %d score-element pairs\n", elements);
    
    /* Validate flag combinations */
    int incr = (flags & ZADD_IN_INCR) != 0;
    int nx = (flags & ZADD_IN_NX) != 0;
    int xx = (flags & ZADD_IN_XX) != 0;
    int gt = (flags & ZADD_IN_GT) != 0;
    int lt = (flags & ZADD_IN_LT) != 0;
    
    if (nx && xx) {
        addReplyError(c, "XX and NX options at the same time are not compatible");
        return;
    }
    
    if ((gt && nx) || (lt && nx) || (gt && lt)) {
        addReplyError(c, "GT, LT, and/or NX options at the same time are not compatible");
        return;
    }
    
    if (incr && elements > 1) {
        addReplyError(c, "INCR option supports a single increment-element pair");
        return;
    }
    
    /* Parse all scores first */
    scores = zmalloc(sizeof(double) * elements);
    if (!scores) {
        printf("WASM_SAFE: Failed to allocate scores array\n");
        addReplyError(c, "ERR out of memory");
        return;
    }
    
    for (j = 0; j < elements; j++) {
        if (getDoubleFromObjectOrReply(c, c->argv[scoreidx + j * 2], &scores[j], NULL) != C_OK) {
            printf("WASM_SAFE: Failed to parse score at index %d\n", j);
            zfree(scores);
            return;
        }
    }
    
    /* Lookup or create the sorted set */
    zobj = lookupKeyWrite(c->db, key);
    if (checkType(c, zobj, OBJ_ZSET)) {
        zfree(scores);
        return;
    }
    
    if (zobj == NULL) {
        if (xx) {
            /* No key + XX option: nothing to do */
            printf("WASM_SAFE: No key exists and XX flag set\n");
            zfree(scores);
            goto reply_to_client;
        }
        
        /* Create new sorted set */
        size_t first_ele_len = sdslen(c->argv[scoreidx + 1]->ptr);
        robj *o = wasm_safe_zset_type_create(elements, first_ele_len);
        if (!o) {
            printf("WASM_SAFE: Failed to create sorted set\n");
            zfree(scores);
            addReplyError(c, "ERR failed to create sorted set");
            return;
        }
        zobj = dbAdd(c->db, key, &o);
        printf("WASM_SAFE: Created new sorted set\n");
    } else {
        zsetTypeMaybeConvert(zobj, elements);
        printf("WASM_SAFE: Using existing sorted set\n");
    }
    
    unsigned long llen = zsetLength(zobj);
    printf("WASM_SAFE: Sorted set length before operations: %lu\n", llen);
    
    /* Process all score-element pairs */
    for (j = 0; j < elements; j++) {
        double newscore;
        score = scores[j];
        int retflags = 0;
        
        ele = c->argv[scoreidx + 1 + j * 2]->ptr;
        
        printf("WASM_SAFE: Processing element %d: '%s' with score %f\n", j, ele, score);
        
        int retval = wasm_safe_zset_add(zobj, score, ele, flags, &retflags, &newscore);
        if (retval == 0) {
            printf("WASM_SAFE: Failed to add element (NaN result)\n");
            addReplyError(c, nanerr);
            zfree(scores);
            return;
        }
        
        if (retflags & ZADD_OUT_ADDED) {
            added++;
            printf("WASM_SAFE: Element added\n");
        }
        if (retflags & ZADD_OUT_UPDATED) {
            updated++;
            printf("WASM_SAFE: Element updated\n");
        }
        if (!(retflags & ZADD_OUT_NOP)) {
            processed++;
            printf("WASM_SAFE: Element processed\n");
        }
        
        score = newscore;
    }
    
    server.dirty += (added + updated);
    updateKeysizesHist(c->db, getKeySlot(key->ptr), OBJ_ZSET, llen, llen + added);
    
    printf("WASM_SAFE: ZADD complete - added=%d updated=%d processed=%d\n", added, updated, processed);

reply_to_client:
    if (incr) {
        /* ZINCRBY or INCR option */
        if (processed) {
            addReplyDouble(c, score);
        } else {
            addReplyNull(c);
        }
    } else {
        /* ZADD */
        addReplyLongLong(c, ch ? added + updated : added);
    }
    
    zfree(scores);
    
    if (added || updated) {
        signalModifiedKey(c, c->db, key);
        notifyKeyspaceEvent(NOTIFY_ZSET, incr ? "zincr" : "zadd", key, c->db->id);
    }
}

/* WASM-safe ZINCRBY command implementation */
void wasm_safe_zincrby_command(client *c) {
    if (!c || c->argc != 4 || !c->argv) {
        printf("WASM_SAFE: Invalid ZINCRBY arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR wrong number of arguments for 'zincrby' command");
        return;
    }
    
    /* Create a temporary client structure for ZADD with INCR flag */
    client temp_c = *c;
    
    /* Build new argv: ZADD key INCR score element */
    robj **new_argv = zmalloc(sizeof(robj*) * 5);
    if (!new_argv) {
        addReplyError(c, "ERR out of memory");
        return;
    }
    
    new_argv[0] = createStringObject("ZADD", 4);  /* command */
    new_argv[1] = c->argv[1];                     /* key */
    incrRefCount(new_argv[1]);
    new_argv[2] = createStringObject("INCR", 4);  /* INCR option */
    new_argv[3] = c->argv[2];                     /* score */
    incrRefCount(new_argv[3]);
    new_argv[4] = c->argv[3];                     /* element */
    incrRefCount(new_argv[4]);
    
    temp_c.argc = 5;
    temp_c.argv = new_argv;
    
    printf("WASM_SAFE: Converting ZINCRBY to ZADD with INCR\n");
    wasm_safe_zadd_command(&temp_c);
    
    /* Cleanup */
    for (int i = 0; i < 5; i++) {
        decrRefCount(new_argv[i]);
    }
    zfree(new_argv);
}

/* WASM-safe ZREM command implementation */
void wasm_safe_zrem_command(client *c) {
    if (!c || c->argc < 3 || !c->argv) {
        printf("WASM_SAFE: Invalid ZREM arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR wrong number of arguments for 'zrem' command");
        return;
    }
    
    robj *key = c->argv[1];
    int deleted = 0, keyremoved = 0, j;
    
    kvobj *zobj = lookupKeyWriteOrReply(c, key, shared.czero);
    if (zobj == NULL || checkType(c, zobj, OBJ_ZSET)) return;
    
    int64_t oldlen = (int64_t)zsetLength(zobj);
    printf("WASM_SAFE: ZREM on set with %ld elements\n", (long)oldlen);
    
    /* Remove each specified element */
    for (j = 2; j < c->argc; j++) {
        printf("WASM_SAFE: Attempting to remove element '%s'\n", (char*)c->argv[j]->ptr);
        
        if (zsetDel(zobj, c->argv[j]->ptr)) {
            deleted++;
            printf("WASM_SAFE: Successfully removed element\n");
            
            if (zsetLength(zobj) == 0) {
                dbDeleteSkipKeysizesUpdate(c->db, key);
                keyremoved = 1;
                printf("WASM_SAFE: Sorted set is now empty, key removed\n");
                break;
            }
        } else {
            printf("WASM_SAFE: Element not found\n");
        }
    }
    
    if (deleted) {
        int64_t newlen = oldlen - deleted;
        notifyKeyspaceEvent(NOTIFY_ZSET, "zrem", key, c->db->id);
        if (keyremoved) {
            notifyKeyspaceEvent(NOTIFY_GENERIC, "del", key, c->db->id);
            newlen = -1; /* indicates key was deleted */
        }
        
        updateKeysizesHist(c->db, getKeySlot(key->ptr), OBJ_ZSET, oldlen, newlen);
        signalModifiedKey(c, c->db, key);
        server.dirty += deleted;
    }
    
    printf("WASM_SAFE: ZREM complete - deleted %d elements\n", deleted);
    addReplyLongLong(c, deleted);
}

/* WASM-safe ZCARD command implementation */
void wasm_safe_zcard_command(client *c) {
    if (!c || c->argc != 2 || !c->argv) {
        printf("WASM_SAFE: Invalid ZCARD arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *zobj = lookupKeyReadOrReply(c, c->argv[1], shared.czero);
    if (!zobj || checkType(c, zobj, OBJ_ZSET)) {
        return;
    }
    
    addReplyLongLong(c, zsetLength(zobj));
}

/* WASM-safe ZSCORE command implementation */
void wasm_safe_zscore_command(client *c) {
    if (!c || c->argc != 3 || !c->argv) {
        printf("WASM_SAFE: Invalid ZSCORE arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *zobj = lookupKeyReadOrReply(c, c->argv[1], shared.null[c->resp]);
    if (!zobj || checkType(c, zobj, OBJ_ZSET)) {
        return;
    }
    
    double score;
    if (zsetScore(zobj, c->argv[2]->ptr, &score) == C_ERR) {
        addReplyNull(c);
    } else {
        addReplyDouble(c, score);
    }
}

/* WASM-safe ZRANK command implementation */
void wasm_safe_zrank_command(client *c) {
    if (!c || c->argc != 3 || !c->argv) {
        printf("WASM_SAFE: Invalid ZRANK arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *zobj = lookupKeyReadOrReply(c, c->argv[1], shared.null[c->resp]);
    if (!zobj || checkType(c, zobj, OBJ_ZSET)) {
        return;
    }
    
    double score;
    long rank = zsetRank(zobj, c->argv[2]->ptr, 0, &score); /* 0 = forward direction */
    if (rank >= 0) {
        addReplyLongLong(c, rank);
    } else {
        addReplyNull(c);
    }
}

/* WASM-safe ZREVRANK command implementation */
void wasm_safe_zrevrank_command(client *c) {
    if (!c || c->argc != 3 || !c->argv) {
        printf("WASM_SAFE: Invalid ZREVRANK arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *zobj = lookupKeyReadOrReply(c, c->argv[1], shared.null[c->resp]);
    if (!zobj || checkType(c, zobj, OBJ_ZSET)) {
        return;
    }
    
    double score;
    long rank = zsetRank(zobj, c->argv[2]->ptr, 1, &score); /* 1 = reverse direction */
    if (rank >= 0) {
        addReplyLongLong(c, rank);
    } else {
        addReplyNull(c);
    }
}

/* WASM-safe ZRANGE command implementation */
void wasm_safe_zrange_command(client *c) {
    if (!c || c->argc < 4 || !c->argv) {
        printf("WASM_SAFE: Invalid ZRANGE arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    long start, end;
    if ((getLongFromObjectOrReply(c, c->argv[2], &start, NULL) != C_OK) ||
        (getLongFromObjectOrReply(c, c->argv[3], &end, NULL) != C_OK)) {
        return;
    }
    
    kvobj *zobj = lookupKeyReadOrReply(c, c->argv[1], shared.emptyarray);
    if (!zobj || checkType(c, zobj, OBJ_ZSET)) {
        return;
    }
    
    /* Check for WITHSCORES option */
    int withscores = 0;
    if (c->argc > 4 && !strcasecmp(c->argv[4]->ptr, "withscores")) {
        withscores = 1;
    }
    
    /* Create simple result handler */
    zrange_result_handler handler;
    wasm_zrangeResultHandlerInit(&handler, c, ZRANGE_CONSUMER_TYPE_CLIENT);
    if (withscores) {
        wasm_zrangeResultHandlerScoreEmissionEnable(&handler);
    }
    
    /* Call safe implementation */
    wasm_safe_generic_zrange_by_rank_command(&handler, zobj, start, end, withscores, 0);
}