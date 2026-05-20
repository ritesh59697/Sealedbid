"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";

interface SparklesTextProps {
  text: string;
  className?: string;
  sparklesCount?: number;
  colors?: {
    first: string;
    second: string;
  };
}

interface Sparkle {
  id: string;
  x: string;
  y: string;
  color: string;
  delay: number;
  scale: number;
}

const SparkleIcon = ({ color }: { color: string }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={{ display: "block" }}
  >
    <path
      d="M12 0L14.6 9.4L24 12L14.6 14.6L12 24L9.4 14.6L0 12L9.4 9.6L12 0Z"
      fill={color}
    />
  </svg>
);

export const SparklesText = ({
  text,
  className,
  sparklesCount = 8,
  colors = { first: "#eab308", second: "#10b981" },
}: SparklesTextProps) => {
  const [sparkles, setSparkles] = useState<Sparkle[]>([]);

  useEffect(() => {
    const generateSparkles = () => {
      return Array.from({ length: sparklesCount }).map((_, i) => ({
        id: Math.random().toString(36).slice(2),
        x: `${Math.random() * 85 + 5}%`,
        y: `${Math.random() * 80 + 10}%`,
        color: i % 2 === 0 ? colors.first : colors.second,
        delay: Math.random() * 1.5,
        scale: Math.random() * 0.4 + 0.5,
      }));
    };

    setSparkles(generateSparkles());
    
    const interval = setInterval(() => {
      setSparkles(generateSparkles());
    }, 3000);

    return () => clearInterval(interval);
  }, [sparklesCount, colors.first, colors.second]);

  return (
    <span className="relative inline-block">
      {sparkles.map((sparkle) => (
        <motion.span
          key={sparkle.id}
          className="pointer-events-none absolute z-20"
          style={{
            left: sparkle.x,
            top: sparkle.y,
          }}
          initial={{ opacity: 0, scale: 0 }}
          animate={{
            opacity: [0, 1, 1, 0],
            scale: [0, sparkle.scale, sparkle.scale, 0],
            rotate: [0, 90, 180, 270],
          }}
          transition={{
            duration: 1.2,
            delay: sparkle.delay,
            repeat: Infinity,
            repeatDelay: Math.random() * 1.5,
          }}
        >
          <SparkleIcon color={sparkle.color} />
        </motion.span>
      ))}
      <span className={className}>{text}</span>
    </span>
  );
};
