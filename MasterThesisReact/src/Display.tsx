import React, { useState, useRef, useEffect } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import mqtt from "mqtt"
import { useVideoTexture, Text } from "@react-three/drei"

export function Display(): JSX.Element | null {
  const manualMessage = 0
  const noAlert = 1
  const lowLevelOfSmoke = 2
  const mediumLevelOfSmoke = 3
  const highLevelOfSmoke = 4
  const criticalLevelOfSmoke = 5
  const videoLink = "assets/FireAnimation.mp4"
  const mqttTopic = "uganda"
  const mqttServer = "wss://test.mosquitto.org:8081"

  const [sensorReadingsRoom, setSensorReadingsRoom] = useState<number>(noAlert) // Do przełączania alertów - 0 brak, 1 low, 2 medium, 3 high, 4 critical
  const [sensorReadingsKitchen, setSensorReadingsKitchen] = useState<number>(noAlert)
  const [ignoreMqtt, setIgnoreMqtt] = useState(false)
  const [videoVisible, setVideoVisible] = useState(true)
  const objectRef = useRef<THREE.Group>(null)
  const textRef = useRef<THREE.Mesh>(null)
  const { camera, gl } = useThree()
  const maxReading = Math.max(sensorReadingsRoom, sensorReadingsKitchen)
  const minReading = Math.min(sensorReadingsRoom, sensorReadingsKitchen)
  const videoTexture = useVideoTexture(videoLink, {
    loop: true,
    muted: true,
    autoplay: true,
    crossOrigin: "anonymous",
    playsInline: true,
  })

  // MQTT - będzie zmienione na bezpośrednią zmianę stanu z odczytanej wartości MQTT, ale czekam aż przyjdzie DHT22, żeby przerzucić
  // logikę całkowicie na ESP32, a serwer do testów jest publiczny - małe szanse, że ktoś subskrybuje kanał uganda
  useEffect(() => {
    const client = mqtt.connect(mqttServer)
    client.on("connect", () => {
      console.log("MQTT connected")
      client.subscribe(mqttTopic)
    })
    client.on("message", (_topic, payload) => {
      if (ignoreMqtt) return // <--- blokada odbioru
      const parts = payload.toString().split("/")
      const value = parseInt(parts[0], 10)
      const location = parts[1]
      if (location === "room") {
        setSensorReadingsRoom(value)
      } else {
        setSensorReadingsKitchen(value)
      }
    })

    return () => {
      client.end()
    }
  }, [ignoreMqtt])

  useEffect(() => {
    if (maxReading === manualMessage) {
      setIgnoreMqtt(true) // blokujemy odbiór
      const timer = setTimeout(() => setIgnoreMqtt(false), 10000) // 10 sekund
      return () => {
        clearTimeout(timer)
      }
    }
  }, [maxReading])

  const clientRef = useRef<mqtt.MqttClient | null>(null)

  // Tworzymy połączenie MQTT tylko raz dla przycisków
  useEffect(() => {
    const client = mqtt.connect(mqttServer)
    client.on("connect", () => console.log("MQTT connected for buttons"))
    clientRef.current = client

    // funkcja sprzątająca, która zakończy połączenie przy odmontowaniu
    return () => {
      client.end()
    }
  }, [])

  // Blinking every second for high level
  useEffect(() => {
    if (maxReading === highLevelOfSmoke) {
      const interval = setInterval(() => setVideoVisible((v) => !v), 1000)
      return () => clearInterval(interval)
    } else {
      setVideoVisible(true)
    }
  }, [sensorReadingsRoom, sensorReadingsKitchen])

  const cameraVector = useRef(new THREE.Vector3())

  useFrame(({ clock }) => {
    if (!objectRef.current) return

    // Pulsing for high and critical levels
    if (textRef.current && maxReading > 2) {
      const scale = 1 + 0.2 * Math.sin(clock.getElapsedTime() * 1.2)
      textRef.current.scale.set(scale, scale, scale)
    } else if (textRef.current) {
      textRef.current.scale.set(1, 1, 1)
    }

    // Opacity of the video
    if (objectRef.current.children[0]) {
      const mesh = objectRef.current.children[0] as THREE.Mesh
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = maxReading <= 1 ? 0.25 : maxReading === 2 ? 0.5 : videoVisible ? 1 : 0
    }

    // XR positioning
    if (gl.xr.isPresenting) {
      const xrCamera = gl.xr.getCamera()
      const cameraRotation = xrCamera.getWorldDirection(cameraVector.current)
      updateObjectPosition(objectRef, camera.position, cameraRotation)
    }
  })

  const updateObjectPosition = (
    objectRef: React.RefObject<THREE.Group>,
    cameraPosition: THREE.Vector3,
    cameraRotation: THREE.Vector3
  ) => {
    if (!objectRef.current) return
    let xp: number, yp: number, zp: number

    if (cameraRotation.x >= -0.5 && cameraRotation.x <= 0.7 && cameraRotation.z <= -0.5) {
      xp = cameraPosition.x
      yp = cameraPosition.y
      zp = cameraPosition.z - 2
      objectRef.current.position.set(xp, yp, zp)
      objectRef.current.rotation.set(0, 0, 0)
    } else if (cameraRotation.x > 0.7 && cameraRotation.z > -0.7 && cameraRotation.z < 0.7) {
      xp = cameraPosition.x + 1.5
      yp = cameraPosition.y
      zp = cameraPosition.z
      objectRef.current.position.set(xp, yp, zp)
      objectRef.current.rotation.set(0, -Math.PI / 2, 0)
    } else if (cameraRotation.x < -0.5 && cameraRotation.z > -0.9 && cameraRotation.z < 0.7) {
      xp = cameraPosition.x - 1.5
      yp = cameraPosition.y
      zp = cameraPosition.z
      objectRef.current.position.set(xp, yp, zp)
      objectRef.current.rotation.set(0, Math.PI / 2, 0)
    } else {
      xp = cameraPosition.x
      yp = cameraPosition.y
      zp = cameraPosition.z + 2
      objectRef.current.position.set(xp, yp, zp)
      objectRef.current.rotation.set(0, Math.PI, 0)
    }
  }

  function getMessage(smokeLevel: number): string {
    return smokeLevel === manualMessage
      ? "no smoke in"
      : smokeLevel === noAlert
        ? "no smoke in"
        : smokeLevel === lowLevelOfSmoke
          ? "low level of smoke in"
          : smokeLevel === mediumLevelOfSmoke
            ? "medium  level of smoke in"
            : smokeLevel === highLevelOfSmoke
              ? "high  level of smoke in"
              : "critical  level of smoke in"
  }

  if (maxReading <= noAlert && minReading === manualMessage) {
    const handleButtonAccept = () => {
      if (clientRef.current?.connected) {
        clientRef.current.publish("tunaktunaktun", "0")
      }
      setSensorReadingsRoom(noAlert)
      setSensorReadingsKitchen(noAlert)
    }

    const handleButtonRefuse = () => {
      if (clientRef.current?.connected) {
        clientRef.current.publish("tunaktunaktun", "1")
      }
      setSensorReadingsRoom(noAlert)
      setSensorReadingsKitchen(noAlert)
    }

    return (
      <group ref={objectRef}>
        {/* Napis "Dinner is ready" */}
        <Text position={[0, 0.8, 0]} fontSize={0.2} color='blue' anchorX='center' anchorY='middle'>
          Dinner is ready
        </Text>

        {/* Lewy przycisk "Can't right now" */}
        <group position={[-0.6, -0.8, 0]}>
          <mesh
            onClick={handleButtonAccept}
            onPointerOver={(e) => e.object.scale.set(1.05, 1.05, 1.05)}
            onPointerOut={(e) => e.object.scale.set(1, 1, 1)}
          >
            <boxGeometry args={[0.8, 0.3, 0.05]} />
            <meshStandardMaterial color='darkgray' />
          </mesh>
          <Text position={[0, 0, 0.03]} fontSize={0.08} color='white' anchorX='center' anchorY='middle'>
            Can't right now
          </Text>
        </group>

        {/* Prawy przycisk "I am coming" */}
        <group position={[0.6, -0.8, 0]}>
          <mesh
            onClick={handleButtonRefuse}
            onPointerOver={(e) => e.object.scale.set(1.05, 1.05, 1.05)}
            onPointerOut={(e) => e.object.scale.set(1, 1, 1)}
          >
            <boxGeometry args={[0.8, 0.3, 0.05]} />
            <meshStandardMaterial color='green' />
          </mesh>
          <Text position={[0, 0, 0.03]} fontSize={0.08} color='white' anchorX='center' anchorY='middle'>
            I am coming
          </Text>
        </group>
      </group>
    )
  }

  if (maxReading === noAlert) return null
  const warningTextRaw =
    getMessage(sensorReadingsRoom) + " room and \n" + getMessage(sensorReadingsKitchen) + " kitchen"

  const warningText = warningTextRaw.includes("critical")
    ? "critical level of smoke detected! Evacuate immediately!"
    : warningTextRaw
  const warningColor =
    maxReading === criticalLevelOfSmoke
      ? "darkred"
      : maxReading === highLevelOfSmoke
        ? "red"
        : maxReading === mediumLevelOfSmoke
          ? "orange"
          : "green"

  return (
    <group ref={objectRef}>
      {/* Video */}
      <mesh>
        <planeGeometry args={[2, 1.125]} />
        <meshBasicMaterial map={videoTexture} transparent opacity={1} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* Pulsing tekst */}
      <Text
        ref={textRef}
        position={[0, 0.8, 0]}
        fontSize={0.2}
        color={warningColor}
        anchorX='center'
        anchorY='middle'
        lineHeight={1.2}
      >
        {warningText}
      </Text>
    </group>
  )
}
