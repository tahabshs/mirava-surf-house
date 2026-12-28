/**
 * Shared, non-React state between the page and the WebGL stage.
 * The page writes intent here; the stage reads it every frame.
 */
export const stage = {
  swell: 1.2, // metres, replaced by the live reading once it arrives
  spin: 0, // extra rotation from dragging the board
  spinVelocity: 0,
  shape: 0, // 0 longboard, 1 mid-length, 2 shortboard (fractional while morphing)
};
