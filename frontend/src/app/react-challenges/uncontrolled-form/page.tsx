/*
Challenge: Uncontrolled Form

Overview:
Create a simple uncontrolled form with default values and display the submitted data in an alert.

Requirements:
- Display the default values in the form inputs.
- Manage form values without using any React hooks.
- Handle form submission using a submit handler.
- Collect the values from all inputs when the form is submitted.
- Display the collected data inside an alert to verify the submission.
- Refactor each input into a reusable Input component.

Notes:
- Learn how to work with uncontrolled form inputs in React.
- Understand how to collect form data using the browser's FormData API.
- Practice handling form submissions and extracting input values without using state.
- Refactor repeated elements into reusable components for cleaner code.
- Compare controlled vs uncontrolled components to understand when each is useful.

Tests:
- renders form fields with default values
- updates input values when user types
- displays the submitted form data in an alert
*/

'use client';

import { Box,Button,TextField, Typography } from '@mui/material';


interface InputProps{
  label:string,
  name:string,
  type?:string
  defaultValue:string;
}


function Input({label,name,type='text',defaultValue}:InputProps){
  return <TextField label={label} name={name} type={type} defaultValue={defaultValue}></TextField>
}

export default function UncontrolledFormPage() {

const handleSubmit=(e:React.FormEvent<HTMLFormElement>)=>{
e.preventDefault();

const formData=new FormData(e.currentTarget);

const data=Object.fromEntries(formData.entries());
console.log("--------------",formData);

alert(JSON.stringify(data,null,2))




}

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight="bold">
        Uncontrolled Form Challenge
      </Typography>



      <form onSubmit={handleSubmit}>
        {/* <TextField type='text' label='name' name='name' defaultValue='kaushik'/>
        <TextField type='email' label='email' name='email' defaultValue='kaush49@gmail.com'/>
         */}

         <Input label="name" name="name" defaultValue="kaushik" />
<Input type="email" label="email" name="email" defaultValue="kaush49@gmail.com" />
        <Button type='submit' variant='contained'>Submit</Button>
              </form>
              </Box>
  );
}
