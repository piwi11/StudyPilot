export const categories = [
  "Examen",
  "Trabajo",
  "Deberes",
  "Estudio",
  "Extraescolar",
];
export type Entry = {
  resourceIds?: string[];
  id: string;
  title: string;
  date: string;
  time: string;
  kind: number;
  notes: string;
  done: boolean;
};
export function shift(date: Date, n: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, 12);
}
export function key(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function samples(today: Date): Entry[] {
  return (
    [
      [-18, "Inglés", 0],
      [-15, "Piano", 4],
      [-14, "Álgebra", 3],
      [-12, "Mapa físico", 1],
      [-10, "Química", 0],
      [-8, "Lectura", 2],
      [-6, "Historia", 3],
      [-5, "Natación", 4],
      [-3, "Dibujo", 1],
      [-2, "Lengua", 2],
      [0, "Ejercicios de Mate", 2, "16:00"],
      [0, "Repasar Biología", 3, "17:00"],
      [0, "Clase de piano", 4, "18:30"],
      [0, "Leer capítulo 5", 2, "20:00"],
      [1, "Inglés", 3],
      [2, "Biología", 0],
      [3, "Ensayo", 1],
      [5, "Piano", 4],
      [7, "Historia", 0],
      [8, "Física", 2],
      [10, "Geografía", 1],
      [12, "Natación", 4],
      [14, "Francés", 3],
      [17, "Mate", 0],
      [21, "Proyecto", 1],
    ] as [number, string, number, string?][]
  ).map(([offset, title, kind, time = "16:00"], i) => ({
    id: String(i),
    title,
    kind,
    time,
    date: key(shift(today, offset)),
    notes: "",
    done: offset < 0 || (time === "16:00" && offset === 0),
  }));
}
