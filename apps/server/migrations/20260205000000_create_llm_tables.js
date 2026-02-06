/**
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("llm_providers", (table) => {
    table.string("id", 36).primary();
    table.string("name", 255).notNullable().unique();
    table.string("provider_type", 32).notNullable();
    table.text("base_url", "longtext").nullable();
    table.text("api_key_env", "longtext").nullable();
    table.text("api_key", "longtext").nullable();
    table.text("default_model", "longtext").nullable();
    table.bigInteger("created_at_ms").notNullable();
    table.bigInteger("updated_at_ms").notNullable();

    table.index(["updated_at_ms"], "idx_llm_providers_updated_at");
  });

  await knex.schema.createTable("llm_prompts", (table) => {
    table.string("id", 36).primary();
    table.string("name", 255).notNullable().unique();
    table.text("prompt_md", "longtext").notNullable();
    table.bigInteger("created_at_ms").notNullable();
    table.bigInteger("updated_at_ms").notNullable();

    table.index(["updated_at_ms"], "idx_llm_prompts_updated_at");
  });

  await knex.schema.createTable("llm_agents", (table) => {
    table.string("id", 36).primary();
    table.string("name", 255).notNullable().unique();
    table.string("provider_id", 36).notNullable();
    table.text("model", "longtext").nullable();
    table.text("prompt_md", "longtext").notNullable();
    table.string("prompt_id", 36).nullable();
    table.bigInteger("created_at_ms").notNullable();
    table.bigInteger("updated_at_ms").notNullable();

    table.index(["updated_at_ms"], "idx_llm_agents_updated_at");
    table.index(["provider_id"], "idx_llm_agents_provider");
    table.index(["prompt_id"], "idx_llm_agents_prompt");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("llm_agents");
  await knex.schema.dropTableIfExists("llm_prompts");
  await knex.schema.dropTableIfExists("llm_providers");
}

