import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip } from 'react-leaflet';
export default function Map({ buses }) {
  const first = buses[0]?.route.stops[0];
  if (!first) return <p>No route to show.</p>;
  return (
    <MapContainer key={buses.length === 1 ? buses[0]._id : 'all'} center={[first.lat, first.lng]} zoom={13} className="z-0 h-96 rounded-lg">
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
      {buses.map(b => [
        <Polyline key={b._id} positions={b.route.stops.map(s => [s.lat, s.lng])} />,
        ...b.route.stops.map(s => <CircleMarker key={b._id + s.name} center={[s.lat, s.lng]} radius={5}><Tooltip>{s.name}</Tooltip></CircleMarker>),
        b.active && b.location?.lat != null && <CircleMarker key={b._id + 'bus'} center={[b.location.lat, b.location.lng]} radius={11} pathOptions={{ color: '#b45309', fillOpacity: 0.9 }}>
          <Tooltip permanent>{b.number}{b.location.simulated ? ' (simulated)' : ''}</Tooltip>
        </CircleMarker>
      ])}
    </MapContainer>
  );
}
