importScripts('layout.js');

self.onmessage = ({ data: { room, goals } }) => {
  self.postMessage(RoomLayout.plan(room, goals));
};
