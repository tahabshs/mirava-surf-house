export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: {
      ink: '#04222B',     // deep petrol, from the logo
      petrol: '#063B47',
      glass: '#1C7F72',   // light through the wave face
      foam: '#E8F2EE',
      sun: '#FFB071',     // dawn sky in the footage
      ember: '#F2703D',
      sand: '#EFE0C9',     // tadelakt in daylight, the inside of the house
      clay: '#9C4124',     // terracotta
    },
    fontFamily: { sans: ['"Mona Sans Variable"', '"Alexandria Variable"', 'system-ui', 'sans-serif'] },
    transitionTimingFunction: { swell: 'cubic-bezier(.2,.8,.2,1)' },
  } },
  plugins: [],
}
