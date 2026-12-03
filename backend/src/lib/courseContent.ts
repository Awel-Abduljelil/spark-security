export function normalizeWeekIds(content: any) {
  if (!content || !Array.isArray(content.weeks)) return content;
  return {
    ...content,
    weeks: content.weeks.map((week: any, index: number) => ({
      ...week,
      id:
        typeof week?.id === "string" && week.id.trim()
          ? week.id.trim()
          : `week-${index + 1}`,
    })),
  };
}
