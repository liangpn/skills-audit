/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("settings", (table) => {
    // MySQL doesn't allow TEXT as a primary key; keep it portable.
    table.string("key", 255).primary();
    table.text("value", "longtext").notNullable();
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("settings");
}

