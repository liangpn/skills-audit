/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("skill_usage_events", (table) => {
    table.string("id", 36).primary();
    table.string("tool", 32).notNullable();
    table.text("skill_key", "longtext").notNullable();
    table.string("managed_skill_id", 36).nullable();
    table.bigInteger("ts_ms").notNullable();
    table.text("workdir", "longtext").notNullable();
    table.text("project_path", "longtext").notNullable();
    table.text("log_path", "longtext").notNullable();
    table.bigInteger("log_line").notNullable();
    table.bigInteger("created_at_ms").notNullable();

    table.unique(["tool", "log_path", "log_line"], {
      indexName: "uq_skill_usage_events_tool_log",
    });

    table.index(["tool", "ts_ms"], "idx_skill_usage_events_tool_ts");
    table.index(["tool", "skill_key", "ts_ms"], "idx_skill_usage_events_tool_skill_ts");
  });

  await knex.schema.createTable("codex_scan_cursors", (table) => {
    // MySQL doesn't allow TEXT as a primary key; keep it portable.
    table.string("log_path", 1024).primary();
    table.bigInteger("last_line").notNullable();
    table.bigInteger("updated_at_ms").notNullable();
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("codex_scan_cursors");
  await knex.schema.dropTableIfExists("skill_usage_events");
}

