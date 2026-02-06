function kindLabelForOutputKind(outputKind: string): string {
  switch (outputKind) {
    case "work_rule":
      return "工作准则文档（Markdown）";
    case "skill":
      return "Skill 的 SKILL.md（Markdown + YAML frontmatter）";
    case "skill_audit":
      return "Skill 审计报告（Markdown）";
    default:
      throw new Error(`invalid outputKind: ${outputKind}`);
  }
}

export function buildLlmUserPrompt(args: {
  mode: string;
  outputKind: string;
  sourceMd: string;
  analysisMd?: string | null;
}): string {
  const mode = args.mode.trim().toLowerCase();
  const outputKind = args.outputKind.trim().toLowerCase();
  const sourceMd = args.sourceMd;

  const kindLabel = kindLabelForOutputKind(outputKind);

  switch (mode) {
    case "fusion":
      return `任务：将多个输入融合为一份新的 ${kindLabel}。\n\
要求：\n\
- 去重合并相似/重复的内容\n\
- 保留关键约束、流程与注意事项\n\
- 输出只包含最终的 Markdown 文本，不要额外解释\n\
\n\
输入：\n\
\`\`\`markdown\n\
${sourceMd.trim()}\n\
\`\`\``;
    case "analysis":
      return `任务：对多个输入做对比分析，并给出合并建议。\n\
输出：使用 Markdown，包含：\n\
- 总览\n\
- 重复/冲突点\n\
- 推荐保留/删除/合并的条目\n\
- 建议的最终大纲（可选）\n\
\n\
输入：\n\
\`\`\`markdown\n\
${sourceMd.trim()}\n\
\`\`\``;
    case "optimize": {
      const analysisMd = args.analysisMd?.trim();
      if (!analysisMd) {
        throw new Error("analysisMd is required for optimize mode");
      }
      return `任务：根据“分析/评审意见”优化输入内容，产出最终的 ${kindLabel}。\n\
要求：\n\
- 严格遵循分析/评审意见与用户补充要求\n\
- 去重合并相似/重复的内容\n\
- 保留关键约束、流程与注意事项\n\
- 输出只包含最终的 Markdown 文本，不要额外解释\n\
\n\
分析/评审意见（可包含用户补充要求）：\n\
\`\`\`markdown\n\
${analysisMd}\n\
\`\`\`\n\
\n\
原始输入：\n\
\`\`\`markdown\n\
${sourceMd.trim()}\n\
\`\`\``;
    }
    case "audit":
      return `任务：对输入的 Skill/指令资产做“技能审计”，识别风险点并给出改进建议。\n\
输出：使用 Markdown，包含：\n\
- 总览：该 Skill 解决什么问题、主要工作流/使用方式\n\
- 风险点：按类别列出（安全/隐私/提示注入/破坏性操作/供应链/权限/质量/可维护性/冗余/一致性）\n\
  - 每条风险给出：严重级别（高/中/低）、证据（引用输入中的文件路径/片段）、影响、建议修复\n\
- Quick wins：3-10 条可立即改进的建议\n\
- 建议的大纲（可选）：如果要重写/精简该 Skill，建议的结构\n\
\n\
要求：\n\
- 只基于输入，不要编造不存在的文件/内容\n\
- 如果发现疑似密钥/Token/个人信息，标记并建议移除（不要原样完整输出）\n\
- 输出只包含审计报告正文，不要额外解释\n\
\n\
输入：\n\
\`\`\`markdown\n\
${sourceMd.trim()}\n\
\`\`\``;
    default:
      throw new Error(`invalid mode: ${mode}`);
  }
}

