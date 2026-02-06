/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("library_skills", (table) => {
    table.string("id", 36).primary();
    table.string("name", 255).notNullable();
    table.text("root_path", "longtext").notNullable();
    table.string("source_type", 32).notNullable();
    table.text("source_ref", "longtext").nullable();
    table.text("content_hash", "longtext").nullable();
    table.bigInteger("created_at_ms").notNullable();
    table.bigInteger("updated_at_ms").notNullable();

    table.unique(["name", "root_path"], { indexName: "uq_library_skills_name_root_path" });
    table.index(["updated_at_ms"], "idx_library_skills_updated_at");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("library_skills");
}

