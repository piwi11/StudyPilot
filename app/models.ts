export const chatModels = [
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    detail:
      "Para el día a día y organizar el calendario. La opción más económica.",
  },
  {
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    detail: "Para analizar imágenes, gráficos y exámenes escaneados.",
  },
  {
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    detail: "Para consultas complejas y planes con varios pasos. Mayor coste.",
  },
  {
    id: "gpt-6.3-astra",
    name: "GPT-6.3 Astra · Coste muy alto",
    detail:
      "Es el modelo más caro de la lista. Resérvalo para tareas especialmente difíciles. Para el día a día recomendamos Luna.",
  },
];
export const voiceModels = [
  {
    id: "gpt-transcribe",
    name: "GPT-Transcribe",
    detail: "Recomendado para convertir tus grabaciones en texto editable.",
  },
  {
    id: "gpt-4o-mini-transcribe",
    name: "GPT-4o mini Transcribe",
    detail:
      "Opción anterior de bajo coste. Disponible hasta el 26 de febrero de 2027.",
    until: "2027-02-26",
  },
];
export function availableVoiceModels() {
  return voiceModels.filter(
    (model) => !model.until || Date.now() < Date.parse(model.until),
  );
}
export function selectModel(models: { id: string }[], id?: string) {
  return models.find((model) => model.id === id)?.id ?? models[0].id;
}
