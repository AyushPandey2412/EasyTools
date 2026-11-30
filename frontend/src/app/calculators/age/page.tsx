// 'use client'

// import { Box, Typography, TextField, Paper, Button } from '@mui/material'
// import { useState } from "react";
// function Agepage() {

//     const [dob, setDob] = useState("")

// const [ageResult, setAgeResult] = useState<{
//   years: number;
//   months: number;
//   days: number;
// } | null>(null);

//     const [error, setError] = useState("")
//     function calculateAge() {

//         if (!dob) {
//             setError("Please select your date of birth");
//             setAgeResult(null);
//             return;
//         }


//         const today = new Date();

//         const birthdate = new Date(dob)

//         if (isNaN(birthdate.getTime()) || birthdate > today) {
//             setError("Please enter a valid date not in the future")
//             setAgeResult(null);
//             return
//         }
//         setError("")

//         const birthyear = birthdate.getFullYear()
//         const currentYear = today.getFullYear()


//         const birthMonth = birthdate.getMonth();
//         const currentMonth = today.getMonth();

//         const birthDay = birthdate.getDate();
//         const currentDay = today.getDate();


//         let years=currentYear - birthyear;

//         let months=currentMonth-birthMonth;

//         let days=currentDay-birthDay;

//   i

//         const age = currentYear - birthyear

    
//     }
//     return (
//         <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 3 }}>

//             <Paper elevation={3} sx={{ p: 3, borderRadius: 3, maxWidth: 400, display: "flex", flexDirection: "column", gap: 2 }}>
//                 <Typography variant='h4' fontWeight="bold">Age calculator</Typography>

//                 <TextField label="Date of Birth" type='date' value={dob}
//                     onChange={(e) => { setDob(e.target.value); setError(""); setAgeResult(null) }}
//                     InputLabelProps={{ shrink: true }} inputProps={{ max: new Date().toISOString().split("T")[0] }}
//                     sx={{ maxWidth: 300 }}
//                     error={Boolean(error)}
//                     helperText={error}
//                 >

//                 </TextField>

//                 <Button variant='contained' onClick={calculateAge}>Calculate Age</Button>


//                 {ageResult !== null && <Typography>Age: {ageResult}</Typography>}

//             </Paper>
//         </Box>

//     )
// }

// export default Agepage