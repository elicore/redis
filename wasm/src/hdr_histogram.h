#ifndef HDR_HISTOGRAM_H_WASM_STUB
#define HDR_HISTOGRAM_H_WASM_STUB

/* WASM stub for hdr_histogram.h - Histograms disabled for WASM */

/* Histogram structure stub */
struct hdr_histogram {
    int dummy;
};

/* Histogram iteration structure stub */
struct hdr_iter {
    int dummy;
};

/* Function stubs - all return success/no-op */
static inline int hdr_init(int64_t min, int64_t max, int digits, struct hdr_histogram** histogram) {
    (void)min; (void)max; (void)digits; (void)histogram;
    return 0;
}

static inline int hdr_record_value(struct hdr_histogram* histogram, int64_t value) {
    (void)histogram; (void)value;
    return 0;
}

static inline int64_t hdr_value_at_percentile(struct hdr_histogram* histogram, double percentile) {
    (void)histogram; (void)percentile;
    return 0;
}

static inline int64_t hdr_max(struct hdr_histogram* histogram) {
    (void)histogram;
    return 0;
}

static inline int64_t hdr_min(struct hdr_histogram* histogram) {
    (void)histogram;
    return 0;
}

static inline double hdr_mean(struct hdr_histogram* histogram) {
    (void)histogram;
    return 0.0;
}

static inline int64_t hdr_stddev(struct hdr_histogram* histogram) {
    (void)histogram;
    return 0;
}

static inline void hdr_reset(struct hdr_histogram* histogram) {
    (void)histogram;
}

static inline void hdr_close(struct hdr_histogram* histogram) {
    (void)histogram;
}

#endif /* HDR_HISTOGRAM_H_WASM_STUB */