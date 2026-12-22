import { useEffect } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { useI18n } from '../i18n'
import 'leaflet/dist/leaflet.css'

function Pick({ onPick }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })
  return null
}

const CAMPUS = [25.0355, 121.4325]

function ZoomTitles() {
  const map = useMap()
  const { t } = useI18n()
  useEffect(() => {
    const zoomIn = map.getContainer().querySelector('.leaflet-control-zoom-in')
    const zoomOut = map.getContainer().querySelector('.leaflet-control-zoom-out')
    if (zoomIn) {
      zoomIn.title = t('zoomIn')
      zoomIn.setAttribute('aria-label', t('zoomIn'))
    }
    if (zoomOut) {
      zoomOut.title = t('zoomOut')
      zoomOut.setAttribute('aria-label', t('zoomOut'))
    }
  }, [map, t])
  return null
}

export default function MiniMap({ markers = [], onPick, height = 280 }) {
  const first = markers.find((marker) => marker.lat && marker.lng)
  const center = first ? [first.lat, first.lng] : CAMPUS
  return (
    <MapContainer center={center} zoom={first ? 16 : 15} style={{ height, width: '100%' }} scrollWheelZoom={false}>
      <ZoomTitles />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {onPick && <Pick onPick={onPick} />}
      {markers.map((marker) => (
        <CircleMarker
          key={marker.id}
          center={[marker.lat, marker.lng]}
          radius={9}
          pathOptions={{ color: marker.color || '#1A9B8A', fillColor: marker.color || '#1A9B8A', fillOpacity: 0.9 }}
        >
          {marker.label && <Popup><a href={marker.href || '#'}>{marker.label}</a></Popup>}
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
