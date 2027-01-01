import {expect, test} from "@jest/globals";
import {PersistCache} from "src/libraries/types/persistCache";
import type {SaveData} from "src/libraries/types/savedata/saveData";
import {CURRENT_DATA_VERSION} from "src/libraries/types/savedata/version";
import {CharacterChunkHandler} from "src/unicode-search/service/characterChunkHandler";
import {FavoriteChunkHandler} from "src/unicode-search/service/favoriteChunkHandler";
import {MetaChunkHandler} from "src/unicode-search/service/metaChunkHandler";
import {PoolChunkHandler} from "src/unicode-search/service/poolChunkHandler";
import {RootDataBootstrapper} from "src/unicode-search/service/rootDataBootstrapper";
import {UseHistoryChunkHandler} from "src/unicode-search/service/useHistoryChunkHandler";

test("a fresh install persists an empty usage history", async () => {
    let saved: SaveData | null = null;
    const cache = new PersistCache<SaveData | null>(async () => null, async data => {
        saved = data;
    });
    const bootstrapper = new RootDataBootstrapper(
        cache,
        new MetaChunkHandler(),
        new PoolChunkHandler(),
        new CharacterChunkHandler({
            download: async () => [{id: 65, glyph: "A", name: "latin capital letter a", category: "Lu"}],
        }),
        new UseHistoryChunkHandler(),
        new FavoriteChunkHandler(),
    );

    await bootstrapper.initializeData();

    expect(saved).toMatchObject({useHistory: {initialized: true, codePoints: []}});
});

const entry = {
    id: 0x1F7E1,
    firstUse: "2025-02-01T00:00:00Z",
    lastUse: "2025-02-02T00:00:00Z",
    timesUsed: 3,
};

test("keeps existing usage records when loading the current format", async () => {
    const handler = new UseHistoryChunkHandler();
    const current = {initialized: true, version: CURRENT_DATA_VERSION, codePoints: [entry]};
    const result = await handler.updateData(handler.initData(current), new Set());
    expect(result.codePoints).toEqual([entry]);
});

test("migrates legacy usage once without replacing later edits", async () => {
    const handler = new UseHistoryChunkHandler();
    const legacy = {
        initialized: true,
        version: "0.7.0" as const,
        codepoints: [{
            codepoint: "🟡",
            firstUsed: entry.firstUse,
            lastUsed: entry.lastUse,
            useCount: entry.timesUsed,
        }],
    };

    const migrated = await handler.updateData(handler.initData(legacy), new Set());
    expect(migrated.codePoints).toEqual([entry]);

    migrated.codePoints[0].timesUsed++;
    const reloaded = await handler.updateData(handler.initData(migrated), new Set());
    expect(reloaded.codePoints[0].timesUsed).toBe(4);
});
