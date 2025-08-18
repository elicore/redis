/**
 * Post-initialization script for Redis WASM module
 * Provides utilities and convenience functions after WASM runtime is ready
 */

Module.postRun.push(function() {
    console.log('Redis WASM module ready');
    
    // Validate required exports are available
    var requiredExports = [
        '_redis_init',
        '_redis_command',
        '_redis_cleanup',
        '_redis_memory_usage',
        '_malloc',
        '_free'
    ];
    
    var missingExports = requiredExports.filter(function(exportName) {
        return typeof Module[exportName] !== 'function';
    });
    
    if (missingExports.length > 0) {
        console.warn('Missing required exports:', missingExports);
        if (Module.onError && typeof Module.onError === 'function') {
            Module.onError(new Error('Missing required WASM exports: ' + missingExports.join(', ')));
        }
    } else {
        console.log('All required Redis WASM exports are available');
    }
    
    // Set up enhanced utilities
    Module._setupUtilities();
    
    // Initialize Redis-specific features
    Module._initializeRedisFeatures();
    
    // Set up performance monitoring
    Module._setupPerformanceMonitoring();
});

// Enhanced utility functions for JavaScript integration
Module._setupUtilities = function() {
    // Enhanced command formatting with validation
    Module.formatCommand = function(cmdArray) {
        if (!Array.isArray(cmdArray)) {
            throw new Error('Command must be an array');
        }
        
        return cmdArray.map(function(arg) {
            if (arg === null || arg === undefined) {
                return '';
            }
            return String(arg);
        }).join(' ');
    };

    // Enhanced RESP response parser
    Module.parseResponse = function(response) {
        if (!response) return null;

        var firstChar = response[0];
        var content = response.slice(1);

        switch (firstChar) {
            case '+': // Simple string
                return content.replace(/\r\n$/, '');
            case '-': // Error
                var error = new Error(content.replace(/\r\n$/, ''));
                error.isRedisError = true;
                throw error;
            case ':': // Integer
                return parseInt(content.replace(/\r\n$/, ''), 10);
            case '$': // Bulk string
                var lines = content.split('\r\n');
                var length = parseInt(lines[0], 10);
                if (length === -1) return null;
                return lines[1] || '';
            case '*': // Array
                return Module._parseArrayResponse(content);
            default:
                return response.replace(/\r\n$/, '');
        }
    };

    // Array response parser
    Module._parseArrayResponse = function(content) {
        var lines = content.split('\r\n');
        var count = parseInt(lines[0], 10);
        
        if (count === -1) return null;
        if (count === 0) return [];
        
        var result = [];
        var lineIndex = 1;
        
        for (var i = 0; i < count; i++) {
            if (lineIndex >= lines.length) break;
            
            var itemType = lines[lineIndex][0];
            var itemContent = lines[lineIndex].slice(1);
            
            switch (itemType) {
                case '$':
                    var len = parseInt(itemContent, 10);
                    lineIndex++;
                    if (len === -1) {
                        result.push(null);
                    } else {
                        result.push(lines[lineIndex] || '');
                        lineIndex++;
                    }
                    break;
                case ':':
                    result.push(parseInt(itemContent, 10));
                    lineIndex++;
                    break;
                case '+':
                    result.push(itemContent);
                    lineIndex++;
                    break;
                default:
                    result.push(lines[lineIndex]);
                    lineIndex++;
            }
        }
        
        return result;
    };

    // Enhanced memory allocation with error handling
    Module.allocateString = function(str) {
        if (typeof str !== 'string') {
            str = String(str);
        }
        
        var len = Module.lengthBytesUTF8(str) + 1;
        var ptr = Module._malloc(len);
        
        if (ptr === 0) {
            throw new Error('Failed to allocate memory for string');
        }
        
        Module.stringToUTF8(str, ptr, len);
        return ptr;
    };

    // Safe string deallocation
    Module.freeString = function(ptr) {
        if (ptr && ptr !== 0) {
            try {
                Module._free(ptr);
            } catch (e) {
                console.warn('Failed to free string pointer:', e.message);
            }
        }
    };

    // Batch string allocation
    Module.allocateStringArray = function(strings) {
        var pointers = [];
        var arrayPtr = 0;
        
        try {
            // Allocate individual strings
            for (var i = 0; i < strings.length; i++) {
                pointers.push(Module.allocateString(strings[i]));
            }
            
            // Allocate pointer array
            arrayPtr = Module._malloc(pointers.length * 4);
            if (arrayPtr === 0) {
                throw new Error('Failed to allocate memory for string array');
            }
            
            // Set pointers in array
            for (var i = 0; i < pointers.length; i++) {
                Module.setValue(arrayPtr + i * 4, pointers[i], 'i32');
            }
            
            return {
                arrayPtr: arrayPtr,
                stringPtrs: pointers,
                count: pointers.length
            };
        } catch (error) {
            // Cleanup on error
            pointers.forEach(function(ptr) {
                Module.freeString(ptr);
            });
            if (arrayPtr !== 0) {
                Module._free(arrayPtr);
            }
            throw error;
        }
    };

    // Free string array
    Module.freeStringArray = function(allocation) {
        if (allocation && allocation.stringPtrs) {
            allocation.stringPtrs.forEach(function(ptr) {
                Module.freeString(ptr);
            });
        }
        if (allocation && allocation.arrayPtr) {
            Module._free(allocation.arrayPtr);
        }
    };

    console.log('Enhanced utilities initialized');
};

// Initialize Redis-specific features
Module._initializeRedisFeatures = function() {
    // Set up command execution wrapper
    Module.executeRedisCommand = function(command) {
        var allocation = null;
        try {
            var cmdArray = command.split(' ');
            allocation = Module.allocateStringArray(cmdArray);
            
            var resultPtr = Module._redis_command(allocation.arrayPtr);
            if (!resultPtr) {
                throw new Error('Command execution failed');
            }
            
            var resultStr = Module.UTF8ToString(resultPtr);
            Module._free(resultPtr);
            
            return Module.parseResponse(resultStr);
        } catch (error) {
            if (error.isRedisError) {
                throw error;
            }
            throw new Error('Command execution error: ' + error.message);
        } finally {
            if (allocation) {
                Module.freeStringArray(allocation);
            }
        }
    };

    // Pipeline command execution
    Module.executePipeline = function(commands) {
        var results = [];
        
        for (var i = 0; i < commands.length; i++) {
            try {
                var result = Module.executeRedisCommand(commands[i]);
                results.push({ result: result, error: null });
            } catch (error) {
                results.push({ result: null, error: error.message });
            }
        }
        
        return results;
    };

    // Memory usage helper
    Module.getMemoryInfo = function() {
        var used = 0;
        var total = 0;
        
        try {
            used = Module._redis_memory_usage();
            total = Module.HEAP8.length;
        } catch (e) {
            console.warn('Failed to get memory info:', e.message);
        }
        
        return {
            used: used,
            total: total,
            free: total - used,
            percentage: total > 0 ? (used / total) * 100 : 0
        };
    };

    // Database export helper
    Module.exportDatabase = function() {
        var dataPtr = Module._redis_export_db();
        if (!dataPtr) {
            throw new Error('Failed to export database');
        }
        
        try {
            var jsonData = Module.UTF8ToString(dataPtr);
            return JSON.parse(jsonData);
        } catch (error) {
            throw new Error('Failed to parse exported data: ' + error.message);
        } finally {
            Module._free(dataPtr);
        }
    };

    // Database import helper
    Module.importDatabase = function(data) {
        var jsonStr = JSON.stringify(data);
        var dataPtr = Module.allocateString(jsonStr);
        
        try {
            var result = Module._redis_import_db(dataPtr);
            if (result !== 0) {
                throw new Error('Failed to import database');
            }
        } finally {
            Module.freeString(dataPtr);
        }
    };

    console.log('Redis-specific features initialized');
};

// Set up performance monitoring
Module._setupPerformanceMonitoring = function() {
    Module._commandCount = 0;
    Module._commandTimes = [];
    Module._maxTimeSamples = 100;

    // Wrap command execution for performance monitoring
    var originalExecute = Module.executeRedisCommand;
    Module.executeRedisCommand = function(command) {
        var startTime = performance.now ? performance.now() : Date.now();
        
        try {
            var result = originalExecute.call(this, command);
            var endTime = performance.now ? performance.now() : Date.now();
            var duration = endTime - startTime;
            
            Module._recordCommandTime(duration);
            Module._commandCount++;
            
            return result;
        } catch (error) {
            var endTime = performance.now ? performance.now() : Date.now();
            var duration = endTime - startTime;
            Module._recordCommandTime(duration);
            throw error;
        }
    };

    // Record command execution time
    Module._recordCommandTime = function(duration) {
        Module._commandTimes.push(duration);
        
        // Keep only recent samples
        if (Module._commandTimes.length > Module._maxTimeSamples) {
            Module._commandTimes.shift();
        }
    };

    // Get performance statistics
    Module.getPerformanceStats = function() {
        var times = Module._commandTimes;
        var stats = {
            commandCount: Module._commandCount,
            sampleCount: times.length,
            averageTime: 0,
            minTime: 0,
            maxTime: 0,
            memoryInfo: Module.getMemoryInfo()
        };
        
        if (times.length > 0) {
            stats.averageTime = times.reduce(function(a, b) { return a + b; }, 0) / times.length;
            stats.minTime = Math.min.apply(Math, times);
            stats.maxTime = Math.max.apply(Math, times);
        }
        
        return stats;
    };

    console.log('Performance monitoring initialized');
};

// Create convenience wrapper for direct access
if (typeof window !== 'undefined') {
    window.RedisWasmModule = Module;
} else if (typeof global !== 'undefined') {
    global.RedisWasmModule = Module;
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Module;
}

// Browser-specific enhancements
if (typeof window !== 'undefined') {
    // Set up automatic cleanup on page unload
    window.addEventListener('beforeunload', function() {
        if (typeof Module._redis_cleanup === 'function') {
            console.log('Performing cleanup before page unload');
            try {
                Module._redis_cleanup();
            } catch (e) {
                console.error('Cleanup error:', e.message);
            }
        }
    });

    // Performance observer for monitoring
    if (typeof PerformanceObserver !== 'undefined') {
        try {
            var observer = new PerformanceObserver(function(list) {
                var entries = list.getEntries();
                entries.forEach(function(entry) {
                    if (entry.name.includes('redis')) {
                        console.log('Redis WASM performance:', entry.name, entry.duration + 'ms');
                    }
                });
            });
            observer.observe({ entryTypes: ['measure'] });
        } catch (e) {
            console.warn('Performance monitoring not available:', e.message);
        }
    }
}

// Node.js-specific enhancements
if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    // Enhanced error handling for Node.js
    process.on('uncaughtException', function(error) {
        console.error('Uncaught exception in Redis WASM:', error);
        
        if (typeof Module._redis_cleanup === 'function') {
            try {
                Module._redis_cleanup();
            } catch (e) {
                console.error('Cleanup during exception handling failed:', e.message);
            }
        }
        
        process.exit(1);
    });

    // Graceful shutdown handling
    process.on('SIGINT', function() {
        console.log('Received SIGINT, shutting down Redis WASM gracefully...');
        
        if (typeof Module._redis_cleanup === 'function') {
            try {
                Module._redis_cleanup();
                console.log('Redis WASM cleanup completed');
            } catch (e) {
                console.error('Cleanup error:', e.message);
            }
        }
        
        process.exit(0);
    });
}

console.log('Redis WASM post-initialization completed');