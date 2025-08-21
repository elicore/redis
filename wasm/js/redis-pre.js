/**
 * Pre-initialization script for Redis WASM module
 * Sets up environment, memory management, and error handling before WASM runtime initialization
 */

// Ensure Module object exists
var Module = typeof Module !== 'undefined' ? Module : {};

// Initialize arrays for callbacks
Module.preRun = Module.preRun || [];
Module.postRun = Module.postRun || [];

// Pre-run initialization
Module.preRun.push(function() {
    console.log('Redis WASM module initializing...');
    
    // Set up initial environment variables
    Module.ENV = Module.ENV || {};
    Module.ENV.REDIS_WASM = '1';
    Module.ENV.REDIS_VERSION = '7.2.0-wasm';
    
    // Initialize performance monitoring
    Module._startTime = Date.now();
    
    // Set up memory pressure monitoring
    Module._memoryPressureCallback = null;
    Module._lastMemoryCheck = 0;
    Module._memoryCheckInterval = 5000; // 5 seconds
});

// Runtime initialization callback
Module.onRuntimeInitialized = function() {
    console.log('Redis WASM runtime initialized');
    
    // File system disabled in this build (FILESYSTEM=0)
    // Redis configuration will be handled in-memory through WASM functions
    console.log('Redis WASM using in-memory configuration (no filesystem)');
    
    // Set up periodic memory monitoring
    if (typeof Module._redis_memory_usage === 'function') {
        Module._startMemoryMonitoring();
    }
    
    // Log initialization time
    var initTime = Date.now() - Module._startTime;
    console.log('Redis WASM initialized in', initTime, 'ms');
    
    // Signal readiness to external code
    if (Module.onReady && typeof Module.onReady === 'function') {
        Module.onReady(Module);
    }
};

// Error and output handling
Module.onAbort = function(what) {
    console.error('Redis WASM aborted:', what);
    if (Module.onError && typeof Module.onError === 'function') {
        Module.onError(new Error('WASM module aborted: ' + what));
    }
};

Module.print = function(text) {
    console.log('[Redis WASM]', text);
};

Module.printErr = function(text) {
    console.error('[Redis WASM Error]', text);
};

// Memory pressure monitoring
Module.onMemoryPressure = function(used, limit) {
    console.warn('Redis WASM memory pressure: ' + used + '/' + limit + ' bytes (' + 
                 Math.round((used / limit) * 100) + '%)');
    
    if (Module._memoryPressureCallback && typeof Module._memoryPressureCallback === 'function') {
        Module._memoryPressureCallback(used, limit);
    }
};

// Start memory monitoring function
Module._startMemoryMonitoring = function() {
    var checkMemory = function() {
        try {
            if (typeof Module._redis_memory_usage !== 'function' || !Module.HEAP8) {
                return; // Skip if not ready yet
            }
            
            var used = Module._redis_memory_usage();
            var limit = Module.HEAP8.length;
            
            // Check if memory usage is above 80%
            if (used && limit && used / limit > 0.8) {
                Module.onMemoryPressure(used, limit);
            }
            
            Module._lastMemoryCheck = Date.now();
        } catch (e) {
            // Silently fail during early initialization
        }
    };
    
    // Initial check
    checkMemory();
    
    // Set up periodic checking
    if (typeof setInterval !== 'undefined') {
        setInterval(checkMemory, Module._memoryCheckInterval);
    }
};

// Utility functions for JavaScript integration
Module.formatCommand = function(cmdArray) {
    return cmdArray.map(function(arg) {
        return String(arg);
    }).join(' ');
};

// Memory allocation helpers
Module.allocateString = function(str) {
    var len = Module.lengthBytesUTF8(str) + 1;
    var ptr = Module._malloc(len);
    Module.stringToUTF8(str, ptr, len);
    return ptr;
};

Module.freeString = function(ptr) {
    if (ptr && ptr !== 0) {
        Module._free(ptr);
    }
};

// Set memory pressure callback
Module.setMemoryPressureCallback = function(callback) {
    Module._memoryPressureCallback = callback;
};

// Browser-specific initialization
if (typeof window !== 'undefined') {
    // Set up cleanup on page unload
    window.addEventListener('beforeunload', function() {
        if (typeof Module._redis_cleanup === 'function') {
            console.log('Cleaning up Redis WASM on page unload');
            Module._redis_cleanup();
        }
    });
    
    // Handle visibility change to pause/resume operations
    document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
            console.log('Page hidden, Redis WASM operations may be throttled');
        } else {
            console.log('Page visible, Redis WASM operations resumed');
        }
    });
}

// Node.js-specific initialization
if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    // Set up cleanup on process exit
    process.on('exit', function() {
        if (typeof Module._redis_cleanup === 'function') {
            console.log('Cleaning up Redis WASM on process exit');
            Module._redis_cleanup();
        }
    });
    
    // Handle uncaught exceptions
    process.on('uncaughtException', function(error) {
        console.error('Uncaught exception in Redis WASM:', error);
        if (typeof Module._redis_cleanup === 'function') {
            Module._redis_cleanup();
        }
        process.exit(1);
    });
}