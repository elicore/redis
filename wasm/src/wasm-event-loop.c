#include "redis-wasm-config.h"
#include "server.h"
#include "ae.h"
#include "monotonic.h"
#include <emscripten.h>

/* Forward declarations for WASM-specific functions */
WASM_EXPORT void handle_timer_event(int timer_id);

/* WASM event loop implementation */
typedef struct wasmEvent {
    int id;
    int mask;
    void (*rfileProc)(void *clientData, int mask);
    void (*wfileProc)(void *clientData, int mask);
    void *clientData;
    struct wasmEvent *next;
} wasmEvent;

typedef struct wasmEventLoop {
    int maxfd;   /* highest file descriptor currently registered */
    int setsize; /* max number of file descriptors tracked */
    long long timeEventNextId;
    int nevents; /* Size of Registered events */
    aeFileEvent *events; /* Registered events */
    aeFiredEvent *fired; /* Fired events */
    aeTimeEvent *timeEventHead;
    int stop;
    void *apidata; /* This is used for polling API specific data */
    aeBeforeSleepProc *beforesleep;
    aeBeforeSleepProc *aftersleep;
    int flags;
    void *privdata[2];
    int next_timer_id; /* WASM-specific timer ID counter */
} wasmEventLoop;

static wasmEventLoop eventLoop = {0};

/* Initialize WASM event loop */
aeEventLoop *aeCreateEventLoop(int setsize) {
    eventLoop.setsize = setsize;
    eventLoop.maxfd = -1;
    eventLoop.timeEventNextId = 0;
    eventLoop.nevents = 0;
    eventLoop.events = zmalloc(sizeof(aeFileEvent) * setsize);
    eventLoop.fired = zmalloc(sizeof(aeFiredEvent) * setsize);
    eventLoop.timeEventHead = NULL;
    eventLoop.stop = 0;
    eventLoop.apidata = NULL;
    eventLoop.beforesleep = NULL;
    eventLoop.aftersleep = NULL;
    eventLoop.flags = 0;
    eventLoop.privdata[0] = NULL;
    eventLoop.privdata[1] = NULL;
    eventLoop.next_timer_id = 1;

    if (eventLoop.events == NULL || eventLoop.fired == NULL) {
        if (eventLoop.events) zfree(eventLoop.events);
        if (eventLoop.fired) zfree(eventLoop.fired);
        return NULL;
    }

    /* Initialize events array */
    for (int i = 0; i < setsize; i++) {
        eventLoop.events[i].mask = AE_NONE;
    }

    return (aeEventLoop*)&eventLoop; /* Cast for compatibility */
}

/* Add file event (stub for WASM) */
int aeCreateFileEvent(aeEventLoop *eventLoop, int fd, int mask,
                      aeFileProc *proc, void *clientData) {
    /* In WASM, we don't have real file descriptors */
    /* This is a stub that always succeeds */
    return AE_OK;
}

/* Delete file event (stub for WASM) */
void aeDeleteFileEvent(aeEventLoop *eventLoop, int fd, int mask) {
    /* Stub implementation */
}

/* Create time event */
long long aeCreateTimeEvent(aeEventLoop *eventLoop, long long milliseconds,
                           aeTimeProc *proc, void *clientData,
                           aeEventFinalizerProc *finalizerProc) {
    wasmEventLoop *wasmLoop = (wasmEventLoop*)eventLoop;
    long long id = wasmLoop->timeEventNextId++;

    /* Create new time event */
    aeTimeEvent *te = zmalloc(sizeof(*te));
    if (te == NULL) return AE_ERR;

    te->id = id;
    te->when = 0; /* monotime will be set by caller if needed */
    te->timeProc = proc;
    te->finalizerProc = finalizerProc;
    te->clientData = clientData;
    te->prev = NULL;
    te->next = eventLoop->timeEventHead;
    te->refcount = 0;

    if (eventLoop->timeEventHead)
        eventLoop->timeEventHead->prev = te;
    eventLoop->timeEventHead = te;

    /* Use Emscripten's setTimeout equivalent */
    EM_ASM({
        setTimeout(function() {
            Module._handle_timer_event($0);
        }, $1);
    }, (int)id, (int)milliseconds);

    return id;
}

/* Timer event handler called from JavaScript */
WASM_EXPORT void handle_timer_event(int timer_id) {
    /* Process timer events */
    /* This would call the appropriate timer callback */
}

/* Main event loop processing */
int aeProcessEvents(aeEventLoop *eventLoop, int flags) {
    /* In WASM, event processing is handled by the browser */
    /* We just need to process any pending timer events */

    int processed = 0;

    /* Process expired keys */
    if (flags & AE_TIME_EVENTS) {
        activeExpireCycle(ACTIVE_EXPIRE_CYCLE_SLOW);
        processed++;
    }

    return processed;
}

/* Stop event loop */
void aeStop(aeEventLoop *eventLoop) {
    eventLoop->stop = 1;
}

/* Delete event loop */
void aeDeleteEventLoop(aeEventLoop *eventLoop) {
    /* Cleanup time events */
    aeTimeEvent *te = eventLoop->timeEventHead;
    while (te) {
        aeTimeEvent *next = te->next;
        if (te->finalizerProc)
            te->finalizerProc(eventLoop, te->clientData);
        zfree(te);
        te = next;
    }

    /* Cleanup allocated memory */
    if (eventLoop->events) zfree(eventLoop->events);
    if (eventLoop->fired) zfree(eventLoop->fired);
    
    eventLoop->events = NULL;
    eventLoop->fired = NULL;
    eventLoop->stop = 1;
}

/* Get current time */
void aeGetTime(long *seconds, long *milliseconds) {
    /* Use Emscripten's time functions */
    double now = emscripten_get_now();
    *seconds = (long)(now / 1000.0);
    *milliseconds = (long)((long long)now % 1000);
}