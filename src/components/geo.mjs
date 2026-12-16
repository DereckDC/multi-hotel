export function distanceKm(p, position) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((p.lat - position.latitude) * rad) / 2) ** 2 +
    Math.cos(position.latitude * rad) *
      Math.cos(p.lat * rad) *
      Math.sin(((p.lng - position.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}
export function invitations(rows, pos) {
  return pos && pos.accuracy <= 40
    ? rows.filter((p) => p.sponsored && distanceKm(p, pos) <= 0.04)
    : [];
}
export function alreadyAllowed(cb) {
  let active = true;
  navigator.permissions
    ?.query({ name: "geolocation" })
    .then((status) => {
      if (active && status.state === "granted")
        navigator.geolocation?.getCurrentPosition(
          (v) => {
            if (active) cb(v.coords);
          },
          () => {},
          { enableHighAccuracy: true, timeout: 8000 },
        );
    })
    .catch(() => {});
  return () => {
    active = false;
  };
}
