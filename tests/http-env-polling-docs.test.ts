import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    AdaptivePoller,
    createConfigStore,
    detectDocumentPreviewKind,
    excelColumnLetter,
    extractBearerToken,
    extractClientIp,
    fetchWithRetry,
    getQueryParamInsensitive,
    isLoopbackIp,
    normalizeBaseUrl,
    parseBasicAuth,
    parseBoolean,
    parseCsvSet,
    parseCsvText,
    parseEnumEnv,
    parseIntEnv,
    parseNodeEnv,
    parsePort,
    parseSafeQueryParams,
    toSafeQueryKeys,
} from "../dist/esm/index.js";

describe("@co-company/utils — HTTP, Env, Polling & Documents", () => {
    it("parses Bearer/Basic auth, query params, client IP, and retries fetch", async () => {
        assert.equal(extractBearerToken("Bearer my-token-123"), "my-token-123");
        assert.equal(extractBearerToken("Basic abc"), undefined);

        const basic = parseBasicAuth(`Basic ${Buffer.from("admin:s3cr3t:pass").toString("base64")}`);
        assert.deepEqual(basic, { username: "admin", password: "s3cr3t:pass" });

        const params = parseSafeQueryParams("?Token=abc&mode=hls");
        assert.equal(getQueryParamInsensitive(params, ["api_token", "token"]), "abc");
        assert.deepEqual(toSafeQueryKeys("?token=secret&mode=hls"), ["token", "mode"]);

        assert.equal(isLoopbackIp("::ffff:127.0.0.1"), true);
        assert.equal(isLoopbackIp("10.0.0.5"), false);
        assert.equal(
            extractClientIp({ headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" }, ip: "127.0.0.1" }),
            "203.0.113.10",
        );

        let attempts = 0;
        const res = await fetchWithRetry(
            "https://example.test/ping",
            {},
            {
                maxRetries: 2,
                retryDelayMs: 5,
                fetchImpl: async () => {
                    attempts += 1;
                    if (attempts < 2) throw new Error("transient network error");
                    return new Response("pong", { status: 200 });
                },
            },
        );
        assert.equal(attempts, 2);
        assert.equal(await res.text(), "pong");
    });

    it("parses environment variables and config stores safely", () => {
        assert.equal(parsePort("8080"), 8080);
        assert.throws(() => parsePort("99999"));
        assert.equal(parseNodeEnv("production"), "production");
        assert.equal(parseBoolean("yes", false), true);
        assert.equal(parseBoolean("0", true), false);
        assert.equal(parseIntEnv("15", "TIMEOUT", { fallback: 5, min: 1, max: 60 }), 15);
        assert.equal(parseEnumEnv("CBCS", "SCHEME", ["cbcs", "cenc"] as const, "cbcs"), "cbcs");
        assert.deepEqual(Array.from(parseCsvSet("a, b , , c")), ["a", "b", "c"]);
        assert.equal(normalizeBaseUrl("https://api.example.com///"), "https://api.example.com");

        const store = createConfigStore<"PORT" | "HOST">({ PORT: "4000" });
        assert.equal(store.getEnv("PORT", "3000"), "4000");
        assert.equal(store.getEnv("HOST", "localhost"), "localhost");
    });

    it("runs AdaptivePoller with stop outcome and error backoff", async () => {
        let ticks = 0;
        const delays: Array<number | null> = [];
        await new Promise<void>((resolve) => {
            const poller = new AdaptivePoller({
                waitingIntervalMs: 10,
                activeIntervalMs: 20,
                errorBaseIntervalMs: 10,
                onNextDelayChange: (sec) => delays.push(sec),
                onTick: async () => {
                    ticks += 1;
                    if (ticks === 1) throw new Error("temporary");
                    if (ticks === 2) return "waiting";
                    resolve();
                    return "stop";
                },
            });
            poller.start(true);
        });
        assert.equal(ticks, 3);
        assert.ok(delays.length >= 2);
    });

    it("detects document preview kinds and parses CSV/TSV", () => {
        assert.equal(detectDocumentPreviewKind("report.pdf"), "pdf");
        assert.equal(detectDocumentPreviewKind("contract.docx"), "docx");
        assert.equal(detectDocumentPreviewKind("metrics.xlsx"), "xlsx");
        assert.equal(detectDocumentPreviewKind("export.csv"), "csv");
        assert.equal(detectDocumentPreviewKind("photo.webp"), "image");
        assert.equal(detectDocumentPreviewKind("readme.md"), "text");
        assert.equal(detectDocumentPreviewKind("archive.bin"), "unsupported");

        assert.equal(excelColumnLetter(0), "A");
        assert.equal(excelColumnLetter(26), "AA");

        const parsed = parseCsvText('Name;Score\n"Alice; Jr";95\nBob;88\n', "Scores");
        assert.equal(parsed.sheets[0]?.name, "Scores");
        assert.deepEqual(parsed.sheets[0]?.columns, ["A", "B"]);
        assert.deepEqual(parsed.sheets[0]?.rows, [
            ["Name", "Score"],
            ["Alice; Jr", "95"],
            ["Bob", "88"],
        ]);
    });
});
