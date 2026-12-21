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
    name: "GPT-6.3 Astra",
    detail: "Para tareas que requieren razonamiento avanzado.",
  },
];
export const voiceModels = [
  {
    id: "gpt-transcribe",
    name: "GPT-Transcribe",
    detail: "Recomendado para convertir tus grabaciones en texto editable.",
  },
];
export function selectModel(models: { id: string }[], id?: string) {
  return models.find((model) => model.id === id)?.id ?? models[0].id;
}
