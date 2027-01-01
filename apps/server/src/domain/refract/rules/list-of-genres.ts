// A list for each genre, the most telling genre first: nearly everything is a
// drama or a comedy, so those come last. TMDB names some genres otherwise for TV
// shows ("Action & Adventure").
const GENRE_LISTS = [
  { list: "Animation 🎨", genres: ["Animation"] },
  { list: "Scary 👻", genres: ["Horror"] },
  { list: "Romance ❤️", genres: ["Romance"] },
  { list: "Sci-Fi & Fantasy 🚀", genres: ["Science Fiction", "Fantasy", "Sci-Fi & Fantasy"] },
  { list: "Crime & Mystery 🔎", genres: ["Crime", "Mystery"] },
  { list: "Action & Adventure 💥", genres: ["Action", "Adventure", "Action & Adventure"] },
  { list: "Thriller 😱", genres: ["Thriller"] },
  { list: "Comedy 😂", genres: ["Comedy"] },
  { list: "Drama 🎭", genres: ["Drama"] },
  { list: "Documentary 🎥", genres: ["Documentary"] },
  { list: "Family 🏡", genres: ["Family", "Kids"] },
];

// The one list for a title none of the chosen tags sorts, from TMDB's English
// genres. None for a genre too rare to have a list.
export function listOfGenres(genres: string[]): string | undefined {
  return GENRE_LISTS.find((entry) => entry.genres.some((genre) => genres.includes(genre)))?.list;
}
