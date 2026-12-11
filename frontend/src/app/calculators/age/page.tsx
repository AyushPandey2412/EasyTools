"use client";

import { useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";

export default function AgePage() {
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [age, setAge] = useState<{ years: number; months: number; days: number } | null>(null);
  const [error, setError] = useState("");

  const calculate = () => {
    const birth = new Date(`${dateOfBirth}T00:00:00`);
    const today = new Date();
    if (!dateOfBirth || Number.isNaN(birth.getTime()) || birth > today) {
      setError("Enter a valid date of birth that is not in the future.");
      setAge(null);
      return;
    }

    let years = today.getFullYear() - birth.getFullYear();
    let months = today.getMonth() - birth.getMonth();
    let days = today.getDate() - birth.getDate();
    if (days < 0) {
      months -= 1;
      days += new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    setError("");
    setAge({ years, months, days });
  };

  return (
    <Box sx={{ p: 3 }}>
      <Paper sx={{ p: 3, maxWidth: 420, display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography variant="h4">Age calculator</Typography>
        <TextField
          label="Date of birth"
          type="date"
          value={dateOfBirth}
          onChange={(event) => { setDateOfBirth(event.target.value); setAge(null); setError(""); }}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: new Date().toISOString().slice(0, 10) } }}
          error={Boolean(error)}
          helperText={error}
        />
        <Button variant="contained" onClick={calculate}>Calculate</Button>
        {age && <Typography>Age: {age.years} years, {age.months} months, {age.days} days</Typography>}
      </Paper>
    </Box>
  );
}
