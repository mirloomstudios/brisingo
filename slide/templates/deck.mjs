// Slide deck "__TITLE__". Build and review: npx brisingo slides __NAME__ --sheets
export default {
  title: '__TITLE__', // of the browser tab
  course: '__TITLE__', // in the footer
  files: [], // scene and sim files of the project that the deck uses; scenes.js and sims/*.js in this folder come by themselves
  slides: [
    { scene: 'title', notes: 'Title slide: brand and title.' },
    {
      title: 'Three **steps**',
      scene: 'steps',
      caption: ['A clear question,', 'built up one step at a time,', 'then explained.'],
      notes: `Each Next shows the next box.

Say what it means before moving on.`,
    },
    { title: 'What you saw', scene: 'summary', steps: 3, notes: 'The cards appear one by one on Next.' },
  ],
};
